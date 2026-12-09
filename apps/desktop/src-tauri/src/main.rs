//! The Jolt desktop app's Rust side: Tauri commands over `jolt-core`.
//!
//! Why it exists: the frontend runs in the system webview and cannot start
//! processes; these commands let it list runtimes and run code (the terminal
//! panel's are in `terminal.rs`). They stay thin: the run loop, timeouts and
//! cleanup live in `jolt_core::session`, where they are tested without a
//! window (BUILD_BRIEF section 4.1).
//! Talks to: the frontend through Tauri's IPC (`apps/desktop/src/ipc/tauri.ts`)
//! and `jolt_core`. Command reference: `docs/reference/ipc.md`.
#![deny(missing_docs)]
// Without this, release builds on Windows open a console window next to the app.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod files;
mod measure;
mod terminal;
mod tools;

use jolt_core::appdata::AppData;
use jolt_core::packages::PackageFolder;
use jolt_core::product::product;
use jolt_core::protocol::Event;
use jolt_core::runtimes::{DetectOptions, Installed, detect};
use jolt_core::session::{RunSpec, RunStart, Session};
use jolt_core::terminal::Terminals;
use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex, MutexGuard};
use tauri::ipc::Channel;
use tauri::{Manager, RunEvent, State};

/// The app's one session, shared by every command, and the locks that keep
/// installs and package changes one at a time.
struct App {
    session: Mutex<Session>,
    /// Held while npm or Bun changes the package folder.
    package_lock: Mutex<()>,
    /// Held while Node.js is being installed.
    install_lock: Mutex<()>,
    /// Set to cancel the running install.
    install_cancel: AtomicBool,
}

impl App {
    fn session(&self) -> MutexGuard<'_, Session> {
        // A command that panicked leaves the session usable; its runners are still tracked.
        self.session.lock().unwrap_or_else(|e| e.into_inner())
    }
}

/// Finds the installed runtimes and remembers them for `run`: `pinned` paths
/// from settings first, then the Node.js Jolt installed, then the rest (BUILD_BRIEF
/// section 5.1). Slow (it starts each runtime once), so it runs off the main thread.
#[tauri::command(async)]
fn runtimes(
    pinned: Vec<(String, String)>,
    app: State<'_, App>,
    folders: State<'_, files::Folders>,
) -> Vec<Installed> {
    let found = detect(&DetectOptions {
        pinned: pinned
            .into_iter()
            .map(|(id, path)| (id, PathBuf::from(path)))
            .collect(),
        managed: tools::managed_executables(&folders),
        ..DetectOptions::default()
    });
    app.session().set_runtimes(found.clone());
    found
}

/// Runs a tab's code. Events stream on `events`; the reply says whether the run started.
#[tauri::command(async)]
fn run(spec: RunSpec, events: Channel<Event>, app: State<'_, App>) -> Result<RunStart, String> {
    let sink = Arc::new(move |event: Event| {
        // The window may be closing; a lost event then has nobody to show it to.
        let _ = events.send(event);
    });
    app.session().run(&spec, sink).map_err(|e| e.to_string())
}

/// Stops a tab's run, if one is going.
#[tauri::command(async)]
fn stop(tab: String, app: State<'_, App>) {
    app.session().stop(&tab);
}

/// Asks for one more level of a truncated value; the reply arrives as an `expanded` event.
#[tauri::command(async)]
fn expand(tab: String, run_id: u32, handle: u32, app: State<'_, App>) -> Result<(), String> {
    app.session()
        .expand(&tab, run_id, handle)
        .map_err(|e| e.to_string())
}

/// Stops a tab's run and its warm runner.
#[tauri::command(async)]
fn close_tab(tab: String, app: State<'_, App>) {
    app.session().close_tab(&tab);
}

fn main() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_dialog::init());
    // Off unless built with `--features updater` and tauri.updater.conf.json (ADR 0029).
    // Nothing checks for updates on its own: the privacy rule allows only network
    // calls the user starts, so turning it on also means adding a command for that.
    #[cfg(feature = "updater")]
    let builder = builder.plugin(tauri_plugin_updater::Builder::new().build());
    let app = builder
        .setup(|app| {
            // Measurement mode keeps its data in its own folder, never the user's (ADR 0028).
            let data = match measure::data_dir() {
                Some(folder) => folder,
                None => app.path().app_data_dir()?,
            };
            // Runs live inside the package folder, so imports find its packages (ADR 0020).
            let session = Session::new(Vec::new(), PackageFolder::open(&data)?)?;
            app.manage(App {
                session: Mutex::new(session),
                package_lock: Mutex::new(()),
                install_lock: Mutex::new(()),
                install_cancel: AtomicBool::new(false),
            });
            app.manage(Terminals::default());
            let documents = match measure::data_dir() {
                Some(_) => data.clone(),
                None => app.path().document_dir().unwrap_or_else(|_| data.clone()),
            };
            app.manage(files::Folders {
                snippets: documents.join(format!("{} Snippets", product().name)),
                data: AppData::new(data),
            });
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            runtimes,
            run,
            stop,
            expand,
            close_tab,
            files::app_paths,
            files::load_file,
            files::save_file,
            files::user_themes,
            files::theme_font,
            files::snippets,
            files::save_snippet,
            files::remove_snippet,
            files::import_snippet,
            files::export_snippet,
            files::pick_folder,
            files::pick_env_file,
            files::read_env_file,
            tools::packages,
            tools::change_packages,
            tools::search_packages,
            tools::format_code,
            tools::install_node,
            tools::cancel_install,
            tools::remove_managed,
            tools::project_runtime,
            tools::open_link,
            measure::measuring,
            measure::measure_report,
            terminal::terminal_shells,
            terminal::terminal_open,
            terminal::terminal_write,
            terminal::terminal_resize,
            terminal::terminal_close,
        ])
        .build(tauri::generate_context!())
        .unwrap_or_else(|error| {
            eprintln!("Jolt could not open its window: {error}");
            std::process::exit(1);
        });
    app.run(|handle, event| {
        // Tauri may exit without running destructors, so stop every runner and shell here.
        if let RunEvent::Exit = event {
            if let Some(app) = handle.try_state::<App>() {
                app.session().shutdown();
            }
            if let Some(terminals) = handle.try_state::<Terminals>() {
                terminals.close_all();
            }
        }
    });
}
