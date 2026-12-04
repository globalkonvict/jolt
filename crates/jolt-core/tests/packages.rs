//! Package tests: installs into the app-managed folder and imports from runs.
//!
//! Why it exists: bare imports must work on every runtime from one folder, and
//! a project's own `node_modules` must win (ADR 0020). No network: the package
//! is a local fixture installed by folder path.
//! Talks to: the installed runtimes and package managers through `common`.

mod common;

use common::{installed, runtimes_under_test};
use jolt_core::packages::PackageFolder;
use jolt_core::protocol::{Event, Preview};
use jolt_core::runtimes::{Installed, PackageAction, PackageRequest, Permissions, preferred};
use jolt_core::session::{EnvVars, RunSpec, RunStart, Session};
use std::path::{Path, PathBuf};
use std::sync::mpsc::channel;
use std::sync::{Arc, Mutex};
use std::time::Duration;

fn fixtures() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/packages")
}

/// A fresh temporary folder, removed when dropped.
struct Temp(PathBuf);
impl Temp {
    fn new(name: &str) -> Temp {
        let dir = std::env::temp_dir().join(format!("jolt-pkg-{name}-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).unwrap();
        Temp(dir.canonicalize().unwrap())
    }
}
impl Drop for Temp {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.0);
    }
}

fn request(action: PackageAction, name: &str) -> PackageRequest {
    PackageRequest {
        action,
        names: vec![name.into()],
        run_scripts: false,
    }
}

fn apply(folder: &PackageFolder, manager: &Installed, action: PackageAction, name: &str) {
    let mut command = folder
        .command(manager, installed(), &request(action, name))
        .unwrap();
    let output = command.output().unwrap();
    assert!(
        output.status.success(),
        "{:?} failed: {}{}",
        command,
        String::from_utf8_lossy(&output.stdout),
        String::from_utf8_lossy(&output.stderr)
    );
}

fn fixture_path() -> String {
    fixtures()
        .join("jolt-fixture-a")
        .to_string_lossy()
        .into_owned()
}

/// Runs `import v from 'jolt-fixture-a'; v` and returns the value and missing packages.
fn import_fixture(
    session: &mut Session,
    runtime: &Installed,
    folder: Option<&Path>,
) -> (String, Vec<String>) {
    let spec = RunSpec {
        tab: "t".into(),
        code: "import v from 'jolt-fixture-a'\nv\n".into(),
        filename: "scratch.js".into(),
        folder: folder.map(|f| f.to_string_lossy().into_owned()),
        runtime: runtime.id.into(),
        runtime_path: runtime.path.to_string_lossy().into_owned(),
        logpoints: vec![],
        timeout_ms: 10_000,
        loop_cap: 10,
        env: EnvVars::default(),
        permissions: Permissions::ALL,
        instrument: true,
    };
    let (sender, receiver) = channel();
    let sender = Mutex::new(sender);
    let start = session
        .run(
            &spec,
            Arc::new(move |event| {
                let _ = sender.lock().unwrap().send(event);
            }),
        )
        .unwrap();
    let RunStart::Started {
        missing_packages, ..
    } = start
    else {
        panic!("expected a started run, got {start:?}");
    };
    let mut seen = Vec::new();
    while let Ok(event) = receiver.recv_timeout(Duration::from_secs(10)) {
        match event {
            Event::Value {
                value: Preview::String { value, .. },
                ..
            } => return (value, missing_packages),
            Event::Finished { .. } => break,
            other => seen.push(other),
        }
    }
    panic!("no value for the import on {}; saw {seen:#?}", runtime.id);
}

fn managers() -> Vec<&'static Installed> {
    ["node", "bun"]
        .iter()
        .filter_map(|id| {
            let found = preferred(installed(), id);
            if found.is_none() {
                println!("SKIPPED {id} package manager: not installed");
            }
            found
        })
        .collect()
}

#[test]
fn installed_packages_import_on_every_runtime_and_remove_works() {
    for manager in managers() {
        let data = Temp::new(&format!("install-{}", manager.id));
        let folder = PackageFolder::open(&data.0).unwrap();
        let names = vec!["jolt-fixture-a".to_string()];
        assert_eq!(folder.missing(&names, None), names);

        apply(&folder, manager, PackageAction::Install, &fixture_path());
        assert!(folder.missing(&names, None).is_empty());
        let packages = folder.installed();
        assert_eq!(packages.len(), 1, "{packages:?}");
        assert_eq!(packages[0].name, "jolt-fixture-a");
        assert_eq!(packages[0].version.as_deref(), Some("1.0.0"));

        let mut session = Session::new(installed().to_vec(), folder.clone()).unwrap();
        for runtime in runtimes_under_test() {
            let (value, missing) = import_fixture(&mut session, runtime, None);
            assert_eq!(
                (value.as_str(), missing.len()),
                ("from-app", 0),
                "{}",
                runtime.id
            );
        }

        apply(&folder, manager, PackageAction::Remove, "jolt-fixture-a");
        assert_eq!(folder.missing(&names, None), names, "{}", manager.id);
        assert!(folder.installed().is_empty());
    }
}

#[test]
fn a_projects_own_package_wins_and_missing_names_are_reported() {
    let Some(manager) = managers().into_iter().next() else {
        return;
    };
    let data = Temp::new("project-data");
    let folder = PackageFolder::open(&data.0).unwrap();
    let project = Temp::new("project");
    let target = project.0.join("node_modules/jolt-fixture-a");
    std::fs::create_dir_all(&target).unwrap();
    for file in ["package.json", "index.js"] {
        let from = fixtures().join("project/modules/jolt-fixture-a").join(file);
        std::fs::copy(from, target.join(file)).unwrap();
    }
    let mut session = Session::new(installed().to_vec(), folder.clone()).unwrap();

    // Neither place has it yet: only the project does, so nothing is missing.
    for runtime in runtimes_under_test() {
        let (value, missing) = import_fixture(&mut session, runtime, Some(&project.0));
        assert_eq!((value.as_str(), missing.len()), ("from-project", 0));
    }
    // Without the project folder the same import is reported missing.
    let names = vec!["jolt-fixture-a".to_string(), "nope".to_string()];
    assert_eq!(folder.missing(&names, None), names);
    assert_eq!(folder.missing(&names, Some(&project.0)), ["nope"]);

    // Both places have it: the project's copy wins.
    apply(&folder, manager, PackageAction::Install, &fixture_path());
    for runtime in runtimes_under_test() {
        let (value, _) = import_fixture(&mut session, runtime, Some(&project.0));
        assert_eq!(value, "from-project", "{}", runtime.id);
        let (value, _) = import_fixture(&mut session, runtime, None);
        assert_eq!(value, "from-app", "{}", runtime.id);
    }

    // Cleaning up the run folder removes the link, never what it points to,
    // and nothing was written into the project (BUILD_BRIEF section 3.2).
    drop(session);
    assert!(
        target.join("index.js").is_file(),
        "the project's package survives"
    );
    let entries: Vec<_> = std::fs::read_dir(&project.0)
        .unwrap()
        .map(|e| e.unwrap().file_name())
        .collect();
    assert_eq!(entries, ["node_modules"]);
    assert!(
        std::fs::read_dir(folder.path().join(".runs"))
            .unwrap()
            .next()
            .is_none()
    );
}
