//! Every child process the app starts goes through `mail_mcp::process::command`, so none opens a
//! console window on Windows (0.1.7: one flashed up for each mail with images). Scans the
//! production sources of all crates and of the Tauri shell; test code may start what it likes.

use std::path::{Path, PathBuf};

/// Starts that need no window flag: macOS-only tools with an absolute path, and the Windows
/// version query of the diagnostics, which sets `CREATE_NO_WINDOW` itself.
const ALLOWED: &[(&str, &str)] = &[
    (
        "crates/mail-engine/src/reading/files.rs",
        "Command::new(\"/usr/bin/xattr\")",
    ),
    (
        "app/src-tauri/src/autostart.rs",
        "Command::new(\"/usr/bin/plutil\")",
    ),
    (
        "app/src-tauri/src/default_app.rs",
        "Command::new(\"/usr/bin/osascript\")",
    ),
    (
        "crates/mail-engine/src/diagnostics/system.rs",
        "Command::new(\"cmd\")",
    ),
    // The function itself.
    ("crates/mail-mcp/src/process.rs", "Command::new(program)"),
];

fn workspace() -> PathBuf {
    Path::new(env!("CARGO_MANIFEST_DIR"))
        .ancestors()
        .nth(2)
        .expect("workspace root")
        .to_path_buf()
}

/// Test-only files and folders inside `src` (unit tests, benches compiled for tests only).
fn is_test_code(path: &Path) -> bool {
    let name = path
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or_default();
    name == "tests.rs"
        || name.ends_with("_tests.rs")
        || name == "bench.rs"
        || path.components().any(|c| c.as_os_str() == "tests")
}

fn sources(root: &Path) -> Vec<PathBuf> {
    let mut dirs: Vec<PathBuf> = std::fs::read_dir(root.join("crates"))
        .expect("crates")
        .filter_map(|entry| Some(entry.ok()?.path().join("src")))
        .filter(|dir| dir.is_dir())
        .collect();
    dirs.push(root.join("app/src-tauri/src"));
    let mut files = Vec::new();
    while let Some(dir) = dirs.pop() {
        for entry in std::fs::read_dir(&dir).expect("source dir") {
            let path = entry.expect("entry").path();
            if path.is_dir() {
                dirs.push(path);
            } else if path.extension().is_some_and(|ext| ext == "rs") && !is_test_code(&path) {
                files.push(path);
            }
        }
    }
    files
}

#[test]
fn every_child_process_starts_without_a_console_window() {
    let root = workspace();
    let files = sources(&root);
    assert!(files.len() > 100, "found only {} source files", files.len());
    let mut found = Vec::new();
    for path in files {
        let relative = path
            .strip_prefix(&root)
            .expect("inside the workspace")
            .to_string_lossy()
            .replace('\\', "/");
        let source = std::fs::read_to_string(&path).expect("source");
        for (number, line) in source.lines().enumerate() {
            let code = line.split("//").next().unwrap_or_default();
            if !code.contains("Command::new(") {
                continue;
            }
            let allowed = ALLOWED
                .iter()
                .any(|(file, call)| relative == *file && code.contains(call));
            if !allowed {
                found.push(format!("{relative}:{}: {}", number + 1, line.trim()));
            }
        }
    }
    assert!(
        found.is_empty(),
        "start child processes with mail_mcp::process::command (no console window on Windows):\n{}",
        found.join("\n")
    );
}
