//! Tauri commands for the app's files, snippets, `.env` files and the native
//! file dialogs.
//!
//! Why it exists: the webview cannot touch the disk. These commands stay thin
//! wrappers over `jolt_core::appdata` and `jolt_core::snippets`, where the rules
//! (allowed names, atomic writes, private files) live and are tested (ADR 0021).
//! Dialogs open from Rust, so the webview needs no dialog permission at all.
//! Talks to: the frontend (`apps/desktop/src/ipc/tauri.ts`), `jolt_core`, and
//! `tauri-plugin-dialog`. Command reference: `docs/reference/ipc.md`.

use jolt_core::appdata::{self, AppData, AppPaths, UserTheme};
use jolt_core::snippets::{self, Snippet};
use std::path::{Path, PathBuf};
use tauri::ipc::Response;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

/// The app's folders, worked out once at start.
pub struct Folders {
    /// The data folder and its files.
    pub data: AppData,
    /// The default snippets folder.
    pub snippets: PathBuf,
}

/// Where the app keeps things.
#[tauri::command(async)]
pub fn app_paths(folders: State<'_, Folders>) -> AppPaths {
    AppPaths {
        data: folders.data.root().to_string_lossy().into_owned(),
        themes: folders.data.themes_dir().to_string_lossy().into_owned(),
        snippets: folders.snippets.to_string_lossy().into_owned(),
    }
}

/// The text of an app file (one of `jolt_core::appdata::APP_FILES`), or null.
#[tauri::command(async)]
pub fn load_file(name: String, folders: State<'_, Folders>) -> Result<Option<String>, String> {
    folders.data.load(&name).map_err(|e| e.to_string())
}

/// Replaces an app file, atomically.
#[tauri::command(async)]
pub fn save_file(name: String, text: String, folders: State<'_, Folders>) -> Result<(), String> {
    folders.data.save(&name, &text).map_err(|e| e.to_string())
}

/// The theme files in the user's themes folder, and its theme folders' `theme.json`.
#[tauri::command(async)]
pub fn user_themes(folders: State<'_, Folders>) -> Vec<UserTheme> {
    folders.data.user_themes()
}

/// A font file from a theme folder, as raw bytes rather than a JSON array (ADR 0031).
#[tauri::command(async)]
pub fn theme_font(path: String, folders: State<'_, Folders>) -> Result<Response, String> {
    folders
        .data
        .theme_font(&path)
        .map(Response::new)
        .map_err(|e| e.to_string())
}

/// The snippets in `folder`.
#[tauri::command(async)]
pub fn snippets(folder: String) -> Result<Vec<Snippet>, String> {
    snippets::list(Path::new(&folder)).map_err(|e| e.to_string())
}

/// Saves a snippet.
#[tauri::command(async)]
pub fn save_snippet(folder: String, name: String, text: String) -> Result<(), String> {
    snippets::save(Path::new(&folder), &name, &text).map_err(|e| e.to_string())
}

/// Deletes a snippet.
#[tauri::command(async)]
pub fn remove_snippet(folder: String, name: String) -> Result<(), String> {
    snippets::remove(Path::new(&folder), &name).map_err(|e| e.to_string())
}

/// Asks for a code file and copies it into `folder`. Returns its snippet name,
/// or null when the dialog was cancelled.
#[tauri::command(async)]
pub fn import_snippet(folder: String, app: AppHandle) -> Result<Option<String>, String> {
    let Some(source) = pick(
        app.dialog()
            .file()
            .add_filter("Code", &snippets::EXTENSIONS)
            .blocking_pick_file(),
    ) else {
        return Ok(None);
    };
    snippets::import(Path::new(&folder), &source)
        .map(Some)
        .map_err(|e| e.to_string())
}

/// Asks where to save a copy of a snippet. Returns false when cancelled.
#[tauri::command(async)]
pub fn export_snippet(folder: String, name: String, app: AppHandle) -> Result<bool, String> {
    let dialog = app.dialog().file().set_file_name(&name);
    let Some(destination) = pick(dialog.blocking_save_file()) else {
        return Ok(false);
    };
    snippets::export(Path::new(&folder), &name, &destination)
        .map(|()| true)
        .map_err(|e| e.to_string())
}

/// Asks for a folder, such as a project to open. Null when cancelled.
#[tauri::command(async)]
pub fn pick_folder(app: AppHandle) -> Option<String> {
    pick(app.dialog().file().blocking_pick_folder()).map(|p| p.to_string_lossy().into_owned())
}

/// Asks for a `.env` file. Returns its path, or null when cancelled.
#[tauri::command(async)]
pub fn pick_env_file(app: AppHandle) -> Option<String> {
    // Dot-files are hidden in most pickers, so no filter: `read_env_file` checks the name.
    pick(app.dialog().file().blocking_pick_file()).map(|p| p.to_string_lossy().into_owned())
}

/// The text of a `.env` file the user chose earlier.
#[tauri::command(async)]
pub fn read_env_file(path: String) -> Result<String, String> {
    appdata::read_env_file(Path::new(&path)).map_err(|e| e.to_string())
}

fn pick(chosen: Option<tauri_plugin_dialog::FilePath>) -> Option<PathBuf> {
    chosen.and_then(|p| p.into_path().ok())
}
