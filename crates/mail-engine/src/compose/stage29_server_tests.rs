//! Stage 29 (decision 0097) against the local test server (Stalwart): a draft written in bob's
//! account moves to the administrator's account when its address is chosen, and is sent from
//! there. Ignored by default; take the shared lock first:
//!
//! ```text
//! scripts/testmail.sh lock stage29 && scripts/testmail.sh start
//! cargo test -p mail-engine --lib compose::stage29_server_tests -- --include-ignored --test-threads=1
//! scripts/testmail.sh unlock stage29
//! ```
//!
//! Alice's seed stays untouched: account A is bob, account B the administrator (both are test
//! accounts with the default folders), the mail goes to bob. Server state is checked through
//! separate IMAP sessions; the test's messages (subject `VmSender <run>`) are removed before and
//! after.

use std::sync::Arc;
use std::time::Duration;

use mail_imap::test_support::{TestAccount, TestEnv};
use mail_imap::{ImapBackend, ImapConnector};
use mail_model::{
    Access, AccountId, AccountSettings, AccountState, Address, ComposeFormat, ComposeSettings,
    CoreEvent, DraftServerState, DraftUpdate, MailBackend, MailConnector, NewDraft, QuotePosition,
    Security, SendState, ServerSettings,
};
use tempfile::TempDir;
use tokio::sync::broadcast;
use tokio::time::Instant;

use crate::credentials::{Credentials, MemorySecretStore};
use crate::sync::SyncConfig;
use crate::sync_state::BackoffPolicy;
use crate::{AppCore, BuildInfo, CoreConfig, CoreServices, ReadingServices, RecordingOpener};

const WAIT: Duration = Duration::from_secs(90);
const MARK: &str = "VmSender";

async fn admin_session(env: &TestEnv, who: &TestAccount) -> ImapBackend {
    ImapConnector::new()
        .connect(&env.config(who, Security::Tls, Access::ReadWrite))
        .await
        .expect("admin session")
}

/// (folder, subject, from) of every message of the account whose subject has `mark`.
async fn marked(session: &mut ImapBackend, mark: &str) -> Vec<(String, String, String)> {
    let mut found = Vec::new();
    for remote in session.list_mailboxes().await.expect("list") {
        if !remote.is_selectable() {
            continue;
        }
        let opened = session.open_mailbox(&remote.name).await.expect("select");
        let uids = session.search_uids(&opened).await.expect("search");
        if uids.is_empty() {
            continue;
        }
        for header in session.fetch_headers(&opened, &uids).await.expect("fetch") {
            if header.subject.contains(mark) {
                let from = header
                    .from
                    .first()
                    .map(|a| a.email.clone())
                    .unwrap_or_default();
                found.push((remote.name.clone(), header.subject, from));
            }
        }
    }
    session.raw_command("UNSELECT", |_| false).await.ok();
    found
}

/// Removes every message of the account whose subject has [`MARK`].
async fn clean(session: &mut ImapBackend) {
    for remote in session.list_mailboxes().await.expect("list") {
        if !remote.is_selectable() {
            continue;
        }
        let opened = session.open_mailbox(&remote.name).await.expect("select");
        let uids = session.search_uids(&opened).await.expect("search");
        if uids.is_empty() {
            continue;
        }
        let ours: Vec<_> = session
            .fetch_headers(&opened, &uids)
            .await
            .expect("fetch")
            .into_iter()
            .filter(|h| h.subject.contains(MARK))
            .map(|h| h.uid)
            .collect();
        if ours.is_empty() {
            continue;
        }
        let set = mail_model::UidSet::from_uids(ours);
        for line in [
            format!("UID STORE {set} +FLAGS.SILENT (\\Deleted)"),
            format!("UID EXPUNGE {set}"),
        ] {
            let reply = session
                .raw_command(&line, |_| false)
                .await
                .unwrap_or_else(|err| panic!("{line}: {err}"));
            assert!(reply.ok, "{line}: {}", reply.text);
        }
    }
    session.raw_command("UNSELECT", |_| false).await.ok();
}

struct Engine {
    _dir: TempDir,
    core: AppCore<ImapConnector>,
    events: broadcast::Receiver<CoreEvent>,
}

impl Engine {
    async fn start(env: &TestEnv) -> Self {
        let dir = TempDir::new().expect("temp dir");
        let mut services = CoreServices::with_connector(
            Credentials::new(MemorySecretStore::new()),
            ImapConnector::new(),
        );
        services.sync = SyncConfig {
            backoff: BackoffPolicy {
                base: Duration::from_millis(100),
                max: Duration::from_secs(1),
                jitter: 0.5,
            },
            extra_root_ca: Some(env.extra_root()),
            ..SyncConfig::default()
        };
        services.reading = ReadingServices {
            opener: Arc::new(RecordingOpener::default()),
            open_dir: Some(dir.path().join("open")),
            ..ReadingServices::default()
        };
        let core = AppCore::start(
            CoreConfig {
                data_dir: dir.path().join("data"),
                build: BuildInfo {
                    version: "0.0.0".into(),
                    commit: None,
                    build_date: None,
                },
            },
            services,
        )
        .await;
        let events = core.subscribe();
        Self {
            _dir: dir,
            core,
            events,
        }
    }

    async fn add(&mut self, env: &TestEnv, who: &TestAccount) -> AccountId {
        let server = |port, security| ServerSettings {
            host: env.host.clone(),
            port,
            security,
            username: who.address.clone(),
        };
        let account = self
            .core
            .add_account(
                AccountSettings {
                    credential: Default::default(),
                    protocol: Default::default(),
                    email: who.address.clone(),
                    display_name: String::new(),
                    imap: server(env.imaps_port, Security::Tls),
                    smtp: server(env.submission_port, Security::Starttls),
                },
                who.password.clone(),
            )
            .await
            .expect("add account")
            .id;
        let deadline = Instant::now() + WAIT;
        loop {
            let synced = self
                .core
                .list_accounts()
                .await
                .expect("accounts")
                .iter()
                .any(|a| {
                    a.id == account
                        && a.status.state == AccountState::Idle
                        && a.status.last_sync_at.is_some()
                });
            if synced {
                break;
            }
            assert!(Instant::now() < deadline, "{} did not sync", who.address);
            let _ = tokio::time::timeout(Duration::from_millis(200), self.events.recv()).await;
        }
        self.core
            .set_writes_enabled(account, true)
            .await
            .expect("writes on");
        account
    }

    async fn until<T, F, Fut>(&self, what: &str, mut probe: F) -> T
    where
        F: FnMut() -> Fut,
        Fut: std::future::Future<Output = Option<T>>,
    {
        let deadline = Instant::now() + WAIT;
        loop {
            if let Some(value) = probe().await {
                return value;
            }
            assert!(Instant::now() < deadline, "timed out waiting for {what}");
            tokio::time::sleep(Duration::from_millis(250)).await;
        }
    }

    /// Nothing pending in the account's outbox, and nothing failed or in conflict.
    async fn settled(&self, account: AccountId) {
        let counts = self
            .until("the outbox to settle", || async {
                let counts = self.core.outbox_counts(account).await.ok()?;
                (counts.pending == 0).then_some(counts)
            })
            .await;
        if counts.failed > 0 || counts.conflict > 0 {
            let ops = self
                .core
                .list_operations(account, None, 50)
                .await
                .expect("operations");
            panic!("failed operations: {ops:#?}");
        }
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
#[ignore = "needs the local test server (scripts/testmail.sh start)"]
async fn a_draft_moved_to_another_account_goes_out_from_there_and_leaves_no_copy_behind() {
    let env = TestEnv::require();
    let run = format!(
        "{MARK} {}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map_or(0, |d| d.as_secs())
    );
    let (a_who, b_who) = (env.bob.clone(), env.admin.clone());
    let mut a_server = admin_session(&env, &a_who).await;
    let mut b_server = admin_session(&env, &b_who).await;
    clean(&mut a_server).await;
    clean(&mut b_server).await;

    let mut engine = Engine::start(&env).await;
    let a = engine.add(&env, &a_who).await;
    let b = engine.add(&env, &b_who).await;
    engine
        .core
        .set_compose_settings(ComposeSettings {
            send_delay_seconds: 0,
            ..ComposeSettings::default()
        })
        .await
        .expect("no undo delay");

    // A new mail in A (bob), saved to his Drafts folder.
    let draft = engine
        .core
        .create_draft(NewDraft::New {
            account_id: a,
            identity_id: None,
            to: Vec::new(),
        })
        .await
        .expect("draft");
    let draft = engine
        .core
        .save_draft(
            draft.id.clone(),
            DraftUpdate {
                identity_id: draft.identity_id,
                to: vec![Address {
                    name: Some("Bob Baker".into()),
                    email: a_who.address.clone(),
                }],
                cc: Vec::new(),
                bcc: Vec::new(),
                subject: run.clone(),
                format: ComposeFormat::Html,
                body_html: "<p>Moved from one account to another.</p>".into(),
                body_text: String::new(),
                include_quote: true,
                quote_position: QuotePosition::Above,
                include_signature: true,
                signature_id: None,
            },
        )
        .await
        .expect("save");
    engine
        .core
        .close_draft(draft.id.clone())
        .await
        .expect("close");
    engine
        .until("the draft in A's Drafts folder", || async {
            let d = engine.core.get_draft(draft.id.clone()).await.ok()?;
            (d.server == DraftServerState::Saved).then_some(())
        })
        .await;
    let on_a = marked(&mut a_server, &run).await;
    assert_eq!(
        on_a.iter().map(|(f, ..)| f.as_str()).collect::<Vec<_>>(),
        ["Drafts"],
        "{on_a:?}"
    );

    // B's address chosen: the draft moves; A's copy is removed through A's outbox.
    let b_identity = engine
        .core
        .list_compose_identities(b)
        .await
        .expect("identities")[0]
        .id;
    let moved = engine
        .core
        .set_draft_sender(draft.id.clone(), b_identity)
        .await
        .expect("move");
    assert_eq!(moved.account_id, b);
    engine.settled(a).await;
    let on_a = marked(&mut a_server, &run).await;
    assert!(on_a.is_empty(), "nothing left in A: {on_a:?}");
    engine
        .core
        .close_draft(draft.id.clone())
        .await
        .expect("close");
    engine
        .until("the draft in B's Drafts folder", || async {
            let d = engine.core.get_draft(draft.id.clone()).await.ok()?;
            (d.server == DraftServerState::Saved).then_some(())
        })
        .await;
    let on_b = marked(&mut b_server, &run).await;
    assert_eq!(
        on_b.iter().map(|(f, ..)| f.as_str()).collect::<Vec<_>>(),
        ["Drafts"],
        "{on_b:?}"
    );

    // Sent from B: through B's server, the copy in B's Sent folder, no draft left anywhere.
    let mail = engine
        .core
        .send_draft(draft.id.clone(), "stage29-send".into())
        .await
        .expect("send");
    assert_eq!(mail.account_id, b);
    engine
        .until("the mail sent", || async {
            engine
                .core
                .list_outgoing(b, None, 50)
                .await
                .ok()?
                .into_iter()
                .any(|m| m.operation_id == mail.operation_id && m.state == SendState::Sent)
                .then_some(())
        })
        .await;
    engine.settled(b).await;
    engine.settled(a).await;
    let (on_a, on_b) = engine
        .until("delivered to A's INBOX", || async {
            let on_a = marked(&mut admin_session(&env, &a_who).await, &run).await;
            let on_b = marked(&mut admin_session(&env, &b_who).await, &run).await;
            on_a.iter()
                .any(|(f, ..)| f == "INBOX")
                .then_some((on_a, on_b))
        })
        .await;
    println!(
        "A ({}): {on_a:?}\nB ({}): {on_b:?}",
        a_who.address, b_who.address
    );
    // Delivered once, from B's address.
    assert_eq!(
        on_a,
        [("INBOX".to_owned(), run.clone(), b_who.address.clone())],
        "A has the delivered mail only: no copy in its Sent or Drafts folder"
    );
    // B: the copy in Sent, no draft.
    assert_eq!(
        on_b,
        [("Sent".to_owned(), run.clone(), b_who.address.clone())],
        "B has the sent copy only"
    );
    assert!(
        engine
            .core
            .list_outgoing(a, None, 50)
            .await
            .expect("A's outbox")
            .is_empty(),
        "nothing went out through A"
    );

    engine.core.shutdown().await;
    clean(&mut admin_session(&env, &a_who).await).await;
    clean(&mut admin_session(&env, &b_who).await).await;
}
