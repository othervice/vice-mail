//! Stage 31: typed text is saved before its page goes.
//!
//! A page saves a draft a few seconds after the last key. Closing a window destroys its web view,
//! and quitting or restarting for an update ends all of them, so the shell asks first:
//! [`SaveDraftsAsked`] goes to the pages that said they listen (`draft_saves_ready`: main,
//! message and composer windows), each saves its open composer and quick reply and answers with
//! `drafts_saved`. The shell waits at most [`SAVE_TIMEOUT`] for all of them together: a page that
//! hangs never keeps a window or the app from closing.
//!
//! - **Closing a window** ([`hold_close`]): the first `CloseRequested` is held back, the page
//!   saves, then the window is asked to close again and does.
//! - **Quitting and restarting**: [`flush`], then go on. [`crate::lifecycle::quit`] does so.
//!
//! macOS ends the app without asking it for "Quit" in the Dock menu and on logging out
//! (`applicationWillTerminate`); what was typed since the last save is lost there.

use std::collections::{HashMap, HashSet};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::{Deserialize, Serialize};
use tauri::{AppHandle, CloseRequestApi, Manager, Runtime, WebviewWindow, WindowEvent};
use tauri_specta::Event;
use tokio::sync::oneshot;

/// Longest wait for the pages. A save is a local write and takes milliseconds.
pub const SAVE_TIMEOUT: Duration = Duration::from_secs(2);

/// Stage 31: the page saves its open drafts now and answers with `drafts_saved(request)`. Its
/// window is about to close, or the app to quit.
#[derive(Debug, Clone, Serialize, Deserialize, specta::Type, tauri_specta::Event)]
#[serde(rename_all = "camelCase")]
pub struct SaveDraftsAsked {
    pub request: u32,
}

/// Where a window's close stands.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Closing {
    /// Its page was asked to save.
    Saving,
    /// The page saved (or did not answer in time): the next close goes through.
    Saved,
}

/// What a `CloseRequested` does.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum CloseStep {
    /// The window closes.
    Close,
    /// The window stays; its page is asked to save, then the window closes.
    Save,
    /// The window stays; its page is saving already.
    Wait,
}

/// A request to save that waits for its pages.
#[derive(Debug)]
struct Wait {
    open: HashSet<String>,
    done: oneshot::Sender<()>,
}

/// Pages asked to save: the request, their windows' labels, and the answer of all of them.
#[derive(Debug)]
struct Asked {
    request: u32,
    labels: Vec<String>,
    done: oneshot::Receiver<()>,
}

#[derive(Debug, Default)]
struct State {
    /// Labels of the windows whose page answers `SaveDraftsAsked`.
    listening: HashSet<String>,
    last_request: u32,
    waits: HashMap<u32, Wait>,
    closing: HashMap<String, Closing>,
}

/// Which pages listen and which have yet to save (managed state).
#[derive(Debug, Default)]
pub struct DraftSaves(Mutex<State>);

impl DraftSaves {
    fn state(&self) -> MutexGuard<'_, State> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The page of window `label` listens now.
    pub fn listens(&self, label: &str) {
        self.state().listening.insert(label.to_owned());
    }

    /// Window `label` is gone: nobody waits for it any more.
    pub fn gone(&self, label: &str) {
        let mut s = self.state();
        s.listening.remove(label);
        s.closing.remove(label);
        let requests: Vec<u32> = s.waits.keys().copied().collect();
        drop(s);
        for request in requests {
            self.saved(request, label);
        }
    }

    /// Starts a request to the page of `only`, or to every page that listens. `None`: nobody to ask.
    fn ask(&self, only: Option<&str>) -> Option<Asked> {
        let mut s = self.state();
        let labels: Vec<String> = s
            .listening
            .iter()
            .filter(|label| only.is_none_or(|only| only == label.as_str()))
            .cloned()
            .collect();
        if labels.is_empty() {
            return None;
        }
        s.last_request = s.last_request.wrapping_add(1);
        let request = s.last_request;
        let (sender, done) = oneshot::channel();
        s.waits.insert(
            request,
            Wait {
                open: labels.iter().cloned().collect(),
                done: sender,
            },
        );
        Some(Asked {
            request,
            labels,
            done,
        })
    }

    /// The page of `label` answered `request`; the last one ends the wait. Unknown ones (late, or
    /// a window that was not asked) change nothing.
    pub fn saved(&self, request: u32, label: &str) {
        let mut s = self.state();
        let Some(wait) = s.waits.get_mut(&request) else {
            return;
        };
        wait.open.remove(label);
        if wait.open.is_empty()
            && let Some(wait) = s.waits.remove(&request)
        {
            // Nobody waits any more after the timeout.
            let _ = wait.done.send(());
        }
    }

    /// Forgets a request; how many pages had not answered.
    fn end(&self, request: u32) -> usize {
        self.state()
            .waits
            .remove(&request)
            .map_or(0, |wait| wait.open.len())
    }

    /// What closing window `label` does now.
    fn close_step(&self, label: &str) -> CloseStep {
        let mut s = self.state();
        match s.closing.get(label) {
            Some(Closing::Saving) => CloseStep::Wait,
            Some(Closing::Saved) => {
                s.closing.remove(label);
                CloseStep::Close
            }
            None if s.listening.contains(label) => {
                s.closing.insert(label.to_owned(), Closing::Saving);
                CloseStep::Save
            }
            None => CloseStep::Close,
        }
    }

    /// The page of `label` had its chance: the next close goes through.
    fn may_close(&self, label: &str) {
        if let Some(closing) = self.state().closing.get_mut(label) {
            *closing = Closing::Saved;
        }
    }

    /// The window did not close after all: the next close asks its page again.
    fn stays(&self, label: &str) {
        self.state().closing.remove(label);
    }
}

/// Asks every open page to save its drafts and waits for them, at most [`SAVE_TIMEOUT`]. Call it
/// before anything that ends the app (quitting, restarting for an update), then go on.
pub async fn flush<R: Runtime>(app: &AppHandle<R>) {
    save(app, None).await;
}

async fn save<R: Runtime>(app: &AppHandle<R>, only: Option<&str>) {
    let Some(saves) = app.try_state::<DraftSaves>() else {
        return;
    };
    let Some(asked) = saves.ask(only) else {
        return;
    };
    let Asked {
        request,
        labels,
        done,
    } = asked;
    for label in &labels {
        if let Err(err) = (SaveDraftsAsked { request }).emit_to(app, label.as_str()) {
            tracing::warn!(%err, "a page could not be asked to save its drafts");
            saves.saved(request, label);
        }
    }
    if tokio::time::timeout(SAVE_TIMEOUT, done).await.is_err() {
        let missing = saves.end(request);
        tracing::warn!(missing, "pages did not save their drafts in time; going on");
    }
}

/// `CloseRequested` of a window: `true` when it is held back until its page saved. The window is
/// asked to close again then.
pub fn hold_close<R: Runtime>(
    app: &AppHandle<R>,
    window: &WebviewWindow<R>,
    api: &CloseRequestApi,
) -> bool {
    let Some(saves) = app.try_state::<DraftSaves>() else {
        return false;
    };
    match saves.close_step(window.label()) {
        CloseStep::Close => return false,
        CloseStep::Wait => {}
        CloseStep::Save => {
            let app = app.clone();
            let window = window.clone();
            tauri::async_runtime::spawn(async move {
                save(&app, Some(window.label())).await;
                let Some(saves) = app.try_state::<DraftSaves>() else {
                    return;
                };
                saves.may_close(window.label());
                if let Err(err) = window.close() {
                    tracing::warn!(%err, "window not closed after its drafts were saved");
                    saves.stays(window.label());
                }
            });
        }
    }
    api.prevent_close();
    true
}

/// Window `label` is gone.
pub fn window_gone<R: Runtime>(app: &AppHandle<R>, label: &str) {
    if let Some(saves) = app.try_state::<DraftSaves>() {
        saves.gone(label);
    }
}

/// Wires a message or composer window (the main window: [`crate::lifecycle::follow_main_window`]).
pub fn follow_window<R: Runtime>(app: &AppHandle<R>, window: &WebviewWindow<R>) {
    let app = app.clone();
    let handle = window.clone();
    window.on_window_event(move |event| match event {
        WindowEvent::CloseRequested { api, .. } => {
            hold_close(&app, &handle, api);
        }
        WindowEvent::Destroyed => window_gone(&app, handle.label()),
        _ => {}
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answered(asked: &mut Asked) -> bool {
        asked.done.try_recv().is_ok()
    }

    #[test]
    fn waits_for_every_page_that_listens() {
        let saves = DraftSaves::default();
        assert!(saves.ask(None).is_none(), "no page: nothing to wait for");
        saves.listens("main");
        saves.listens("composer-1");
        let mut asked = saves.ask(None).expect("two pages");
        assert_eq!(asked.labels.len(), 2);
        saves.saved(asked.request, "main");
        saves.saved(asked.request, "main");
        saves.saved(asked.request + 1, "composer-1");
        assert!(!answered(&mut asked), "the composer has not answered");
        saves.saved(asked.request, "composer-1");
        assert!(answered(&mut asked));
        assert_eq!(saves.end(asked.request), 0);
    }

    #[test]
    fn a_window_that_goes_is_not_waited_for() {
        let saves = DraftSaves::default();
        saves.listens("main");
        saves.listens("message-1");
        let mut all = saves.ask(None).expect("pages");
        let mut own = saves.ask(Some("message-1")).expect("its page");
        assert_eq!(own.labels, ["message-1"]);
        saves.gone("message-1");
        assert!(answered(&mut own));
        assert!(!answered(&mut all));
        saves.saved(all.request, "main");
        assert!(answered(&mut all));
        assert!(saves.ask(Some("message-1")).is_none());
    }

    #[test]
    fn a_page_that_hangs_is_given_up() {
        let saves = DraftSaves::default();
        saves.listens("main");
        let asked = saves.ask(None).expect("page");
        assert_eq!(saves.end(asked.request), 1);
        // Its late answer changes nothing.
        saves.saved(asked.request, "main");
        assert_eq!(saves.end(asked.request), 0);
    }

    #[test]
    fn a_close_asks_once_then_goes_through() {
        let saves = DraftSaves::default();
        assert_eq!(
            saves.close_step("main"),
            CloseStep::Close,
            "the page does not listen (still loading): nothing typed yet"
        );
        saves.listens("main");
        assert_eq!(saves.close_step("main"), CloseStep::Save);
        assert_eq!(saves.close_step("main"), CloseStep::Wait, "pressed again");
        saves.may_close("main");
        assert_eq!(saves.close_step("main"), CloseStep::Close);
        // Kept open after all: the next close asks again.
        assert_eq!(saves.close_step("main"), CloseStep::Save);
        saves.stays("main");
        assert_eq!(saves.close_step("main"), CloseStep::Save);
        // A new window with the same label starts over.
        saves.gone("main");
        assert_eq!(saves.close_step("main"), CloseStep::Close);
    }
}
