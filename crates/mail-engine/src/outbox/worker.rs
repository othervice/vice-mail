//! The outbox worker of one account: its own writer connection (independent of the sync's
//! connections and IDLE), connects when there is work, executes the queue in order, waits out
//! a backoff when the server is unreachable, and logs out after a quiet `linger`. An error only
//! the user can fix (a rejected login, a certificate) is not retried by a timer; see
//! [`wait_for_user`].
//!
//! Every step runs in its own Tokio task with the connection moved in and back out, so a panic
//! (imap-proto can panic on exotic responses) costs the connection, never the app; the
//! operations it was sending stay in flight and are checked after reconnecting.

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::Duration;

use mail_model::{
    Access, AccountId, BackendError, CoreError, ErrorCode, MailWriter, WriteConnector,
};
use mail_store::{StoreError, StoredAccount};
use tokio::sync::{Notify, watch};
use tokio::time::Instant;

use super::Shared;
use super::exec::{self, Connection, StepError};
use crate::sync_state::{Jitter, SplitMix64};

/// Longest wait for LOGOUT when the connection is closed on purpose.
const LOGOUT_LIMIT: Duration = Duration::from_secs(2);
/// Longest single wait for a delayed operation (stage 10): Tokio's timers follow the
/// monotonic clock, which stands still while the computer sleeps; a send scheduled for 9:00
/// must not wait for the hours the lid was closed, so the wall clock is looked at again.
const MAX_DUE_WAIT: Duration = Duration::from_secs(30);

/// After a rejected login, new actions of the user lead to another one at most this often: many
/// rejected logins in a row can lock the account or block the address.
const LOGIN_PAUSE: Duration = Duration::from_secs(5 * 60);

/// How the outbox reaches a running worker.
#[derive(Default)]
pub(crate) struct Signals {
    /// There may be work, or the server may be reachable again.
    pub(crate) kick: Notify,
    /// Set before `kick` when a login has a new chance ([`super::Outbox::wake`]).
    pub(crate) login_again: AtomicBool,
}

/// What woke the worker.
enum Wake {
    Kick,
    Timer,
    Stop,
}

pub(crate) async fn run<C: WriteConnector + 'static>(
    shared: Arc<Shared<C>>,
    account: AccountId,
    signals: Arc<Signals>,
    mut stop: watch::Receiver<bool>,
) {
    let kick = &signals.kick;
    let mut conn: Option<Connection<C::Writer>> = None;
    let mut failures: u32 = 0;
    let mut jitter = SplitMix64::from_entropy();
    let mut purged = false;
    let backoff = |failures: u32, jitter: &mut SplitMix64| {
        shared.config.backoff.delay(failures, jitter.unit())
    };

    loop {
        if *stop.borrow() {
            break;
        }
        let pending = match shared.store.pending_operations(account).await {
            Ok(pending) => pending,
            Err(StoreError::NotFound(_)) => {
                tracing::debug!(%account, "account removed; outbox worker ends");
                break;
            }
            Err(err) => {
                tracing::error!(%account, error = %err, "outbox could not read its queue");
                failures = failures.saturating_add(1);
                match wait(kick, &mut stop, Some(backoff(failures, &mut jitter))).await {
                    Wake::Stop => break,
                    Wake::Kick | Wake::Timer => continue,
                }
            }
        };

        if pending.is_empty() {
            if !purged {
                purged = true;
                purge(&shared, account).await;
            }
            // Keep the connection for a moment (the next action is often seconds away).
            let linger = conn.is_some().then_some(shared.config.linger);
            match wait(kick, &mut stop, linger).await {
                Wake::Stop => break,
                Wake::Kick => {}
                Wake::Timer => {
                    if let Some(open) = conn.take() {
                        logout(open.writer).await;
                    }
                }
            }
            continue;
        }
        purged = false;

        // Stage 5: delayed operations (the undo delay of a send, the next look into Sent) wait
        // for their time; the rest runs in order.
        let now = shared.clock.now_ms();
        let pending: Vec<_> = {
            let due: Vec<_> = pending
                .iter()
                .filter(|op| op.is_due(now))
                .cloned()
                .collect();
            if due.is_empty() {
                let next = pending
                    .iter()
                    .filter_map(|op| op.not_before)
                    .min()
                    .unwrap_or(now);
                let delay = Duration::from_millis(
                    u64::try_from(next.saturating_sub(now)).unwrap_or(0).max(1),
                )
                .min(MAX_DUE_WAIT);
                match wait(kick, &mut stop, Some(delay)).await {
                    Wake::Stop => break,
                    Wake::Kick | Wake::Timer => continue,
                }
            }
            due
        };

        let stored = match shared.store.account(account).await {
            Ok(Some(stored)) => stored,
            Ok(None) => break,
            Err(err) => {
                tracing::error!(%account, error = %err, "outbox could not read the account");
                match wait(kick, &mut stop, Some(backoff(failures.max(1), &mut jitter))).await {
                    Wake::Stop => break,
                    Wake::Kick | Wake::Timer => continue,
                }
            }
        };
        if !stored.writes_enabled {
            // Queued operations fail (`read_only`) and are reverted; in-flight ones wait until
            // writes are on again and are then checked against the server.
            match shared.store.set_writes_enabled(account, false).await {
                Ok(change) => shared.emitter.change(&change),
                Err(err) => tracing::error!(%account, error = %err, "failing queued operations"),
            }
            if let Some(open) = conn.take() {
                logout(open.writer).await;
            }
            match wait(kick, &mut stop, None).await {
                Wake::Stop => break,
                Wake::Kick | Wake::Timer => continue,
            }
        }

        // Stage 5: a send is submitted over SMTP; no IMAP connection needed.
        if let Some(first) = pending.first().filter(|op| exec::compose::is_submit(op)) {
            let task = tokio::spawn(exec::compose::submit(
                Arc::clone(&shared),
                stored.clone(),
                first.clone(),
            ));
            let retry = match task.await {
                Ok(Ok(exec::compose::Submitted::Done(change))) => {
                    failures = 0;
                    if let Some(change) = &change {
                        shared.emitter.change(change);
                    }
                    None
                }
                Ok(Ok(exec::compose::Submitted::RetryLater(change, err))) => {
                    if let Some(change) = &change {
                        shared.emitter.change(change);
                    }
                    Some(err)
                }
                Ok(Err(err)) => {
                    tracing::error!(%account, error = %err, "outbox could not record a send");
                    Some(CoreError::from(err))
                }
                Err(join) => {
                    tracing::error!(%account, panicked = join.is_panic(), "a send ended abnormally");
                    Some(CoreError::Mail(BackendError::Protocol(
                        "the send could not be completed".into(),
                    )))
                }
            };
            if let Some(err) = &retry
                && needs_user(err)
            {
                tracing::warn!(%account, code = ?err.code(), "send waits for the user");
                match wait_for_user(err, &signals, &mut stop).await {
                    Wake::Stop => break,
                    Wake::Kick | Wake::Timer => failures = 0,
                }
            } else if let Some(err) = retry {
                failures = failures.saturating_add(1);
                let delay = backoff(failures, &mut jitter);
                tracing::info!(%account, code = ?err.code(), ?delay, "send waits");
                match wait(kick, &mut stop, Some(delay)).await {
                    Wake::Stop => break,
                    Wake::Kick => failures = 0,
                    Wake::Timer => {}
                }
            }
            continue;
        }

        let open = match conn.take() {
            Some(open) => open,
            None => match connect(&shared, &stored, &signals).await {
                Ok(writer) => {
                    tracing::info!(%account, "outbox connected");
                    Connection::new(writer)
                }
                Err(err) if needs_user(&err) => {
                    tracing::warn!(%account, code = ?err.code(), error = %err, "outbox cannot connect; waiting for the user");
                    match wait_for_user(&err, &signals, &mut stop).await {
                        Wake::Stop => break,
                        Wake::Kick | Wake::Timer => failures = 0,
                    }
                    continue;
                }
                Err(err) => {
                    failures = failures.saturating_add(1);
                    let delay = backoff(failures, &mut jitter);
                    tracing::info!(%account, code = ?err.code(), error = %err, ?delay, "outbox cannot connect; waiting");
                    match wait(kick, &mut stop, Some(delay)).await {
                        Wake::Stop => break,
                        Wake::Kick => failures = 0,
                        Wake::Timer => {}
                    }
                    continue;
                }
            },
        };

        let group = exec::next_group(&pending);
        let store = shared.store.clone();
        let max_attempts = shared.config.max_attempts;
        let checks = shared.config.compose.sent_checks.clone();
        let task = tokio::spawn(async move {
            let mut open = open;
            let result =
                exec::run_step(&mut open, &store, account, max_attempts, &checks, group).await;
            (open, result)
        });
        let error = match task.await {
            Ok((open, Ok(outcome))) => {
                failures = 0;
                conn = Some(open);
                if let Some(change) = &outcome.change {
                    shared.emitter.change(change);
                }
                if outcome.list_changed {
                    shared.emitter.mailboxes_changed(account);
                }
                if !outcome.server_mailboxes.is_empty() {
                    shared
                        .hook()
                        .sync_requested(account, &outcome.server_mailboxes);
                }
                continue;
            }
            Ok((open, Err(StepError::Store(err)))) => {
                conn = Some(open);
                tracing::error!(%account, error = %err, "outbox could not record an outcome");
                CoreError::from(err)
            }
            Ok((_broken, Err(StepError::Connection(err)))) => {
                tracing::info!(%account, code = ?err.code(), error = %err, "outbox connection lost");
                CoreError::Mail(err)
            }
            Err(join) => {
                tracing::error!(%account, panicked = join.is_panic(), "outbox step ended abnormally; reconnecting");
                CoreError::Mail(BackendError::Protocol(
                    "the outbox could not process a server response".into(),
                ))
            }
        };
        failures = failures.saturating_add(1);
        let delay = backoff(failures, &mut jitter);
        tracing::debug!(%account, code = ?error.code(), ?delay, "outbox retries later");
        match wait(kick, &mut stop, Some(delay)).await {
            Wake::Stop => break,
            Wake::Kick => failures = 0,
            Wake::Timer => {}
        }
    }
    if let Some(open) = conn.take() {
        logout(open.writer).await;
    }
}

async fn wait(kick: &Notify, stop: &mut watch::Receiver<bool>, timer: Option<Duration>) -> Wake {
    let sleep = async {
        match timer {
            Some(d) => tokio::time::sleep(d).await,
            None => std::future::pending().await,
        }
    };
    tokio::select! {
        biased;
        _ = stop.wait_for(|stop| *stop) => Wake::Stop,
        () = kick.notified() => Wake::Kick,
        () = sleep => Wake::Timer,
    }
}

/// Whether the server (or the sign-in provider) refused in a way no repetition changes. Local
/// trouble, such as a locked keychain, is retried.
fn needs_user(err: &CoreError) -> bool {
    match err {
        CoreError::Mail(err) => !err.is_transient(),
        _ => err.code() == ErrorCode::OauthSignInRequired,
    }
}

/// Waits without a timer after an error only the user can fix. A kick ends it; after a rejected
/// login only one that gives the login a new chance, or one after [`LOGIN_PAUSE`].
async fn wait_for_user(
    err: &CoreError,
    signals: &Signals,
    stop: &mut watch::Receiver<bool>,
) -> Wake {
    let login = matches!(
        err.code(),
        ErrorCode::AuthFailed | ErrorCode::OauthSignInRequired
    );
    let since = Instant::now();
    loop {
        match wait(&signals.kick, stop, None).await {
            Wake::Stop => return Wake::Stop,
            Wake::Kick | Wake::Timer => {
                if !login
                    || signals.login_again.swap(false, Ordering::SeqCst)
                    || since.elapsed() >= LOGIN_PAUSE
                {
                    return Wake::Kick;
                }
            }
        }
    }
}

async fn connect<C: WriteConnector>(
    shared: &Shared<C>,
    account: &StoredAccount,
    signals: &Signals,
) -> Result<C::Writer, CoreError> {
    // Whatever was announced before is used up by this login.
    signals.login_again.store(false, Ordering::SeqCst);
    // Stage 14: a password or an access token (renewed once if the server rejects it).
    shared
        .credentials
        .with_login(&account.credential_ref, &account.imap, true, |login| {
            let mut config = login.config(&account.imap, Access::ReadWrite);
            crate::protocols::for_account(&mut config, account);
            config.timeouts = shared.config.timeouts;
            config.extra_root_ca = shared.config.extra_root_ca.clone();
            let connector = &shared.connector;
            async move { connector.connect_writer(&config).await }
        })
        .await
}

async fn logout<W: MailWriter>(writer: W) {
    match tokio::time::timeout(LOGOUT_LIMIT, writer.logout()).await {
        Ok(Ok(())) => {}
        Ok(Err(err)) => tracing::debug!(error = %err, "outbox LOGOUT failed"),
        Err(_) => tracing::debug!("outbox LOGOUT timed out"),
    }
}

async fn purge<C>(shared: &Shared<C>, account: AccountId) {
    let keep = i64::try_from(shared.config.keep_confirmed.as_millis()).unwrap_or(i64::MAX);
    let before = shared.clock.now_ms().saturating_sub(keep);
    match shared.store.purge_operations(account, before).await {
        Ok(0) => {}
        Ok(n) => tracing::debug!(%account, purged = n, "confirmed operations purged"),
        Err(err) => tracing::warn!(%account, error = %err, "purging confirmed operations failed"),
    }
}
