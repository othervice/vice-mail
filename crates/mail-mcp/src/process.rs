//! Child processes the app starts, without a console window on Windows.
//!
//! The helper `mail-mcp.exe` and `tasklist.exe` are console programs. The app itself has no
//! console (`windows_subsystem = "windows"`), so Windows opens a new console window for every
//! such child it starts: one flashed up for each mail with images (they are re-encoded in the
//! helper, decision 0046), for each attachment preview (0043) and for each look at the helper's
//! memory while it runs. `CREATE_NO_WINDOW` starts them without one; their pipes work as before.
//!
//! Every child process of the app is started through [`command`] (checked by
//! `tests/no_console.rs`), except the macOS-only tools with an absolute path and the Windows
//! version query of the diagnostics, which sets the flag itself.

use std::ffi::OsStr;

/// `CREATE_NO_WINDOW` from the Windows process creation flags.
#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// A command for `program` that opens no console window on Windows (elsewhere a plain command).
pub fn command(program: impl AsRef<OsStr>) -> tokio::process::Command {
    #[cfg_attr(not(windows), allow(unused_mut))]
    let mut command = tokio::process::Command::new(program);
    #[cfg(windows)]
    command.creation_flags(CREATE_NO_WINDOW);
    command
}
