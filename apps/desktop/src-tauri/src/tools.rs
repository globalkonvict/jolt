//! Tauri commands for packages, formatting and the Node.js that Jolt installs
//! for itself.
//!
//! Why it exists: these start other programs (npm or Bun, a project's
//! formatter, `tar`) or download, so each runs off the main thread, and only
//! one install or package change runs at a time. The rules live in
//! `jolt_core::{packages, search, format, managed}`, where they are tested.
//! Talks to: the frontend (`apps/desktop/src/ipc/tauri.ts`), `jolt_core`, and
//! the shared session in `main.rs`. Command reference: `docs/reference/ipc.md`.

use crate::App;
use crate::files::Folders;
use jolt_core::format::{FormatOptions, format, format_with_project, project_formatter};
use jolt_core::managed::{self, Progress};
use jolt_core::packages::InstalledPackage;
use jolt_core::runtimes::{
    Installed, PackageAction, PackageRequest, ProjectRuntime, Support, choose, preferred,
    project_runtime as asked_for,
};
use jolt_core::search::{PackageHit, search};
use std::cell::Cell;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::Ordering;
use std::time::{Duration, Instant};
use tauri::State;
use tauri::ipc::Channel;

/// Progress events are sent at most this often, so a fast download does not flood the window.
const PROGRESS_EVERY: Duration = Duration::from_millis(100);

/// The packages in the app's package folder.
#[tauri::command(async)]
pub fn packages(app: State<'_, App>) -> Vec<InstalledPackage> {
    app.session().packages().installed()
}

/// Installs, updates or removes packages with the package manager of `runtime`
/// (the active tab's), or another one found. Waits until it finishes.
#[tauri::command(async)]
pub fn change_packages(
    action: PackageAction,
    names: Vec<String>,
    run_scripts: bool,
    runtime: String,
    app: State<'_, App>,
) -> Result<(), String> {
    // npm and Bun both rewrite package.json; two at once would lose a change.
    let _one_at_a_time = app.package_lock.lock().unwrap_or_else(|e| e.into_inner());
    let (folder, all) = {
        let session = app.session();
        (session.packages().clone(), session.runtimes().to_vec())
    };
    let active = preferred(&all, &runtime)
        .or_else(|| all.iter().find(|r| r.support == Support::Supported))
        .ok_or(jolt_core::packages::PackageError::NoPackageManager)
        .map_err(|e| e.to_string())?;
    let request = PackageRequest {
        action,
        names,
        run_scripts,
    };
    folder
        .change(active, &all, &request)
        .map_err(|e| e.to_string())
}

/// Packages on the npm registry matching `query`, for the packages panel's suggestions.
#[tauri::command(async)]
pub fn search_packages(query: String) -> Result<Vec<PackageHit>, String> {
    search(&query).map_err(|e| e.to_string())
}

/// Formats code: with the project's own Prettier or Biome when `folder` has one
/// and `use_project` is on, otherwise with the embedded formatter.
#[tauri::command(async)]
pub fn format_code(
    code: String,
    filename: String,
    options: FormatOptions,
    folder: Option<String>,
    use_project: bool,
    app: State<'_, App>,
) -> Result<String, String> {
    let project = folder
        .filter(|_| use_project)
        .map(PathBuf::from)
        .and_then(|folder| project_formatter(&folder).map(|tool| (folder, tool)));
    let node = preferred(app.session().runtimes(), "node").map(|r| r.path.clone());
    match (project, node) {
        (Some((folder, tool)), Some(node)) => {
            format_with_project(&tool, &node, &folder, &code, &filename)
        }
        _ => format(&code, &filename, &options),
    }
    .map_err(|e| e.to_string())
}

/// Downloads and installs Node.js LTS for Jolt only, sending progress on
/// `progress`. Resolves to the new `node` executable's path.
#[tauri::command(async)]
pub fn install_node(
    progress: Channel<Progress>,
    app: State<'_, App>,
    folders: State<'_, Folders>,
) -> Result<String, String> {
    let Ok(_one_at_a_time) = app.install_lock.try_lock() else {
        return Err("An install is already running. Wait for it to finish or cancel it.".into());
    };
    app.install_cancel.store(false, Ordering::Relaxed);
    // `install_lts` takes `&dyn Fn`, so the throttle's clock lives in a Cell.
    let last = Cell::new(Instant::now() - PROGRESS_EVERY);
    let throttled = |event: Progress| {
        let downloading = matches!(event, Progress::Downloading { .. });
        if !downloading || last.get().elapsed() >= PROGRESS_EVERY {
            last.set(Instant::now());
            let _ = progress.send(event);
        }
    };
    managed::install_lts(folders.data.root(), &throttled, &app.install_cancel)
        .map(|path| path.to_string_lossy().into_owned())
        .map_err(|e| e.to_string())
}

/// Cancels a running install; its partial download is deleted.
#[tauri::command]
pub fn cancel_install(app: State<'_, App>) {
    app.install_cancel.store(true, Ordering::Relaxed);
}

/// Deletes a Node.js that Jolt installed. Refuses anything else.
#[tauri::command(async)]
pub fn remove_managed(
    path: String,
    folders: State<'_, Folders>,
    app: State<'_, App>,
) -> Result<(), String> {
    // Windows cannot delete a running node.exe, and every tab keeps a runner warm.
    app.session().stop_runners();
    managed::remove(folders.data.root(), Path::new(&path)).map_err(|e| e.to_string())
}

/// What the project in `folder` asks for (`.nvmrc`, `engines`, …), and the newest
/// detected runtime that satisfies it, if any (BUILD_BRIEF section 5.1).
#[tauri::command(async)]
pub fn project_runtime(
    folder: String,
    app: State<'_, App>,
) -> Option<(ProjectRuntime, Option<Installed>)> {
    let asked = asked_for(Path::new(&folder))?;
    let chosen = choose(app.session().runtimes(), &asked).cloned();
    Some((asked, chosen))
}

/// The only pages `open_link` opens: each runtime's own install instructions.
/// The onboarding screen links to these (`apps/desktop/src/onboarding/links.ts`).
pub const INSTALL_PAGES: [&str; 3] = [
    "https://nodejs.org/en/download",
    "https://bun.sh/docs/installation",
    "https://docs.deno.com/runtime/getting_started/installation/",
];

/// Opens a runtime's install page in the default browser. Any other URL is refused,
/// so the window cannot open arbitrary links or programs.
#[tauri::command(async)]
pub fn open_link(url: String) -> Result<(), String> {
    if !INSTALL_PAGES.contains(&url.as_str()) {
        return Err(format!("{url} is not a page this app opens."));
    }
    let mut command = if cfg!(target_os = "macos") {
        Command::new("open")
    } else if cfg!(windows) {
        // `start` is built into cmd; the empty title keeps the URL from being read as one.
        let mut cmd = Command::new("cmd");
        cmd.args(["/C", "start", ""]);
        cmd
    } else {
        Command::new("xdg-open")
    };
    command
        .arg(&url)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Could not open a browser: {e}. Visit {url} yourself."))
}

/// The `node` executables Jolt installed, for detection.
pub fn managed_executables(folders: &Folders) -> Vec<PathBuf> {
    managed::executables(folders.data.root())
}
