//! Measurement mode: timings for `scripts/measure`, taken inside the release app.
//!
//! Why it exists: start-up, memory and typing latency can only be measured in
//! the real window, and on macOS nothing outside the app can drive it (ADR 0028).
//! With `JOLT_MEASURE=<folder>` set, the app keeps its data in that folder
//! instead of the user's, the frontend's `measure.ts` reports timings through
//! [`measure_report`], and the app exits when they are done. Without it, nothing
//! here does anything.
//! Talks to: `main.rs` (the data folder), the frontend's `src/measure.ts`, and
//! `scripts/measure.mjs`, which reads the lines this prints.

use std::ffi::OsString;
use std::path::PathBuf;
use tauri::AppHandle;

/// The environment variable that turns measurement mode on.
const VARIABLE: &str = "JOLT_MEASURE";

/// The data folder for measurement, from a `JOLT_MEASURE` value, or None when it is not set.
fn folder_from(value: Option<OsString>) -> Option<PathBuf> {
    value.filter(|v| !v.is_empty()).map(PathBuf::from)
}

/// The data folder to use instead of the user's, when measuring.
pub fn data_dir() -> Option<PathBuf> {
    folder_from(std::env::var_os(VARIABLE))
}

/// Whether the app was started in measurement mode.
#[tauri::command(async)]
pub fn measuring() -> bool {
    data_dir().is_some()
}

/// Prints one measurement line for `scripts/measure.mjs`, and exits the app when `done`.
/// Refused outside measurement mode, so a page can never make the app quit or print.
#[tauri::command(async)]
pub fn measure_report(line: String, done: bool, app: AppHandle) -> Result<(), String> {
    check_measuring(data_dir().is_some())?;
    println!("{VARIABLE} {line}");
    if done {
        app.exit(0);
    }
    Ok(())
}

fn check_measuring(on: bool) -> Result<(), String> {
    if on {
        Ok(())
    } else {
        Err(format!(
            "measurement mode is off; start the app with {VARIABLE}=<folder>"
        ))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn measurement_mode_needs_a_folder() {
        assert_eq!(folder_from(None), None);
        assert_eq!(folder_from(Some(OsString::new())), None);
        assert_eq!(
            folder_from(Some(OsString::from("/tmp/m"))),
            Some(PathBuf::from("/tmp/m"))
        );
    }

    #[test]
    fn reports_are_refused_outside_measurement_mode() {
        assert!(check_measuring(false).unwrap_err().contains("JOLT_MEASURE"));
        assert!(check_measuring(true).is_ok());
    }
}
