//! Stage 29 (decision 0097) through `AppCore` with the fake IMAP server and the recording SMTP
//! sender of `tests::with_core`: the composer's "From" lists every account's addresses, and
//! choosing one of another account moves the draft there. Both accounts log in to the same fake
//! server (it has one set of folders), so these tests check what each account's outbox records
//! and what is submitted; the test against the local test server
//! (`super::stage29_server_tests`) checks the folders of two real accounts.

use std::time::Duration;

use mail_model::{
    AccountId, AccountSettings, AccountState, ActionError, Address, BackendError, ComposeFormat,
    ComposeSettings, CoreError, CoreEvent, Draft, DraftServerState, DraftUpdate, ErrorCode,
    IdentityInput, MailboxRole, NewDraft, OperationKind, OperationState, QuotePosition, Secret,
    Security, SendState, ServerSettings, SignatureId, SignatureInput,
};

use super::tests::with_core::{Bed, drafts_server};
use crate::sync::fake::PASSWORD;

/// Bob's account on the same fake server, synced; its list name empty (the list shows the
/// address), its domain another than alice's.
async fn add_bob(bed: &Bed, writes: bool) -> AccountId {
    let server = |host: &str, port| ServerSettings {
        host: host.into(),
        port,
        security: Security::Tls,
        username: "bob".into(),
    };
    let account = bed
        .core
        .add_account(
            AccountSettings {
                credential: Default::default(),
                protocol: Default::default(),
                email: "bob@other.test".into(),
                display_name: String::new(),
                imap: server("imap.other.test", 993),
                smtp: server("smtp.other.test", 465),
            },
            Secret::new(PASSWORD.into()),
        )
        .await
        .expect("add bob")
        .id;
    bed.until("bob synced", || async {
        bed.core
            .list_accounts()
            .await
            .ok()?
            .into_iter()
            .any(|a| {
                a.id == account
                    && a.status.state == AccountState::Idle
                    && a.status.last_sync_at.is_some()
            })
            .then_some(())
    })
    .await;
    // Bob's folders are the fake server's, alice's too: wait until both know the Drafts folder.
    for id in [bed.account, account] {
        bed.until("a Drafts folder", || async {
            bed.core
                .list_mailboxes(id)
                .await
                .ok()?
                .iter()
                .any(|m| m.role == MailboxRole::Drafts)
                .then_some(())
        })
        .await;
    }
    bed.core
        .set_writes_enabled(account, writes)
        .await
        .expect("writes");
    account
}

/// A bed whose fake server takes APPEND with UIDPLUS (drafts get a server copy).
async fn bed() -> Bed {
    let server = drafts_server();
    server.with(|s| {
        s.append = true;
        s.capabilities.push("UIDPLUS");
    });
    Bed::on(server).await
}

fn update(draft: &Draft, subject: &str) -> DraftUpdate {
    DraftUpdate {
        identity_id: draft.identity_id,
        to: vec![Address {
            name: Some("Carol".into()),
            email: "carol@friends.example".into(),
        }],
        cc: Vec::new(),
        bcc: vec![Address {
            name: None,
            email: "hidden@friends.example".into(),
        }],
        subject: subject.to_owned(),
        format: ComposeFormat::Html,
        body_html: format!("<p>{subject}: the text</p>"),
        body_text: String::new(),
        include_quote: true,
        quote_position: QuotePosition::Above,
        include_signature: true,
        signature_id: None,
    }
}

async fn written(bed: &Bed, subject: &str) -> Draft {
    let draft = bed
        .core
        .create_draft(NewDraft::New {
            account_id: bed.account,
            identity_id: None,
            to: Vec::new(),
        })
        .await
        .expect("draft");
    bed.core
        .save_draft(draft.id.clone(), update(&draft, subject))
        .await
        .expect("save")
}

async fn default_identity(bed: &Bed, account: AccountId) -> mail_model::IdentityId {
    bed.core
        .list_compose_identities(account)
        .await
        .expect("identities")[0]
        .id
}

async fn operations(bed: &Bed, account: AccountId) -> Vec<mail_model::OperationInfo> {
    bed.core
        .list_operations(account, None, 200)
        .await
        .expect("operations")
}

async fn settled(bed: &Bed, account: AccountId) {
    bed.until("the outbox to settle", || async {
        let counts = bed.core.outbox_counts(account).await.ok()?;
        (counts.pending == 0).then_some(())
    })
    .await;
}

async fn sent(bed: &Bed, account: AccountId, subject: &str) {
    bed.until(&format!("{subject:?} sent"), || async {
        bed.core
            .list_outgoing(account, None, 100)
            .await
            .ok()?
            .into_iter()
            .any(|m| m.subject == subject && m.state == SendState::Sent)
            .then_some(())
    })
    .await;
}

fn submitted(bed: &Bed, subject: &str) -> String {
    let needle = format!("Subject: {subject}\r\n");
    let sent = bed.sender.sent.lock().expect("sent");
    let found: Vec<String> = sent
        .iter()
        .map(|m| String::from_utf8_lossy(m).into_owned())
        .filter(|m| m.contains(&needle))
        .collect();
    assert_eq!(found.len(), 1, "{subject:?} submitted once");
    found[0].clone()
}

/// `draftsChanged` events seen within a short while, as (account, changed, removed).
async fn drafts_events(
    events: &mut tokio::sync::broadcast::Receiver<CoreEvent>,
) -> Vec<(
    AccountId,
    Vec<mail_model::DraftId>,
    Vec<mail_model::DraftId>,
)> {
    let mut out = Vec::new();
    while let Ok(Ok(event)) = tokio::time::timeout(Duration::from_millis(300), events.recv()).await
    {
        if let CoreEvent::DraftsChanged {
            account_id,
            changed,
            removed,
        } = event
        {
            out.push((account_id, changed, removed));
        }
    }
    out
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn every_account_is_listed_with_its_addresses_in_the_sidebar_order() {
    let bed = bed().await;
    let work = bed
        .core
        .add_identity(
            bed.account,
            IdentityInput {
                email: "alice@work.test".into(),
                name: "Alice at work".into(),
                reply_to: None,
            },
        )
        .await
        .expect("identity");
    let bob = add_bob(&bed, false).await;
    bed.core
        .rename_account(bed.account, "Privat".into())
        .await
        .expect("list name");

    let listed = bed.core.list_sender_addresses().await.expect("senders");
    assert_eq!(
        listed.iter().map(|a| a.account_id).collect::<Vec<_>>(),
        [bed.account, bob]
    );
    let (alice, bobs) = (&listed[0], &listed[1]);
    assert_eq!(alice.name, "Privat", "the list name");
    assert_eq!(bobs.name, "bob@other.test", "no list name: the address");
    assert!(alice.writes_enabled && !bobs.writes_enabled);
    assert_ne!(alice.color, bobs.color);
    let emails: Vec<&str> = alice.identities.iter().map(|i| i.email.as_str()).collect();
    assert_eq!(
        emails,
        ["alice@fake.test", "alice@work.test"],
        "default first"
    );
    assert!(alice.identities[0].is_default);
    assert_eq!(alice.identities[1].id, work.id);
    assert!(alice.identities.iter().all(|i| i.account_id == bed.account));
    assert_eq!(bobs.identities.len(), 1);
    assert_eq!(bobs.identities[0].email, "bob@other.test");

    // The user's order of the sidebar (decision 0078).
    bed.core
        .reorder_accounts(vec![bob, bed.account])
        .await
        .expect("reorder");
    let listed = bed.core.list_sender_addresses().await.expect("senders");
    assert_eq!(
        listed.iter().map(|a| a.account_id).collect::<Vec<_>>(),
        [bob, bed.account]
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn an_address_of_another_account_moves_the_draft_and_it_goes_out_from_there() {
    let bed = bed().await;
    let bob = add_bob(&bed, true).await;
    let draft = written(&bed, "Moving on").await;
    // Its copy reaches alice's Drafts folder.
    bed.core.close_draft(draft.id.clone()).await.expect("close");
    bed.until("alice's copy", || async {
        let d = bed.core.get_draft(draft.id.clone()).await.ok()?;
        (d.server == DraftServerState::Saved).then_some(())
    })
    .await;
    let before = bed
        .core
        .store_for_tests()
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("row");
    let old_copy = before.server_copy.clone().expect("a copy on the server");
    settled(&bed, bed.account).await;

    let mut events = bed.core.subscribe();
    let bob_identity = default_identity(&bed, bob).await;
    let moved = bed
        .core
        .set_draft_sender(draft.id.clone(), bob_identity)
        .await
        .expect("move");
    assert_eq!(moved.id, draft.id);
    assert_eq!(moved.account_id, bob);
    assert_eq!(moved.identity_id, Some(bob_identity));
    assert_eq!(
        (&moved.subject, &moved.to, &moved.bcc, &moved.body_html),
        (&draft.subject, &draft.to, &draft.bcc, &draft.body_html)
    );
    assert_eq!(
        moved.server,
        DraftServerState::Pending,
        "not on bob's server yet"
    );
    let after = bed
        .core
        .store_for_tests()
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("row");
    assert_ne!(after.message_id_header, before.message_id_header);
    assert!(
        after.message_id_header.ends_with("@other.test"),
        "a Message-ID in bob's domain: {}",
        after.message_id_header
    );
    // Both accounts' draft lists are told; the open composer is not closed (nothing removed).
    let seen = drafts_events(&mut events).await;
    for account in [bed.account, bob] {
        assert!(
            seen.iter().any(|(a, changed, removed)| *a == account
                && changed.contains(&draft.id)
                && removed.is_empty()),
            "{seen:?}"
        );
    }
    assert!(
        bed.core
            .list_drafts(Some(bed.account))
            .await
            .expect("alice's")
            .is_empty()
    );
    assert_eq!(
        bed.core
            .list_drafts(Some(bob))
            .await
            .expect("bob's")
            .iter()
            .map(|d| d.id.clone())
            .collect::<Vec<_>>(),
        std::slice::from_ref(&draft.id)
    );
    // Alice's outbox removes her copy (through the outbox, with a visible state).
    settled(&bed, bed.account).await;
    let removal = operations(&bed, bed.account)
        .await
        .into_iter()
        .find(|o| o.kind == OperationKind::RemoveCopy)
        .expect("the removal of alice's copy");
    assert_eq!(removal.state, OperationState::Confirmed);
    assert_eq!(removal.action, mail_model::ActionKind::DeleteDraft);
    assert_eq!(old_copy.mailbox.name, "Drafts");

    // Closing saves it to bob's Drafts folder; sending goes out from bob, through his outbox.
    bed.core.close_draft(draft.id.clone()).await.expect("close");
    bed.until("bob's copy", || async {
        let d = bed.core.get_draft(draft.id.clone()).await.ok()?;
        (d.server == DraftServerState::Saved).then_some(())
    })
    .await;
    assert!(
        operations(&bed, bob)
            .await
            .iter()
            .any(|o| o.kind == OperationKind::Append
                && o.action == mail_model::ActionKind::SaveDraft),
        "bob's outbox saved it"
    );
    let mail = bed
        .core
        .send_draft(draft.id.clone(), "send-moved".into())
        .await
        .expect("send");
    assert_eq!(mail.account_id, bob);
    sent(&bed, bob, "Moving on").await;
    let message = submitted(&bed, "Moving on");
    let from = message
        .lines()
        .find(|l| l.starts_with("From: "))
        .expect("a From line");
    assert!(from.contains("bob@other.test"), "{from}");
    assert!(message.contains(&format!("Message-ID: <{}>", after.message_id_header)));
    assert!(
        bed.core
            .list_outgoing(bed.account, None, 100)
            .await
            .expect("alice's outbox")
            .iter()
            .all(|m| m.subject != "Moving on"),
        "nothing went out through alice"
    );
    settled(&bed, bob).await;
    let bobs = operations(&bed, bob).await;
    assert!(
        bobs.iter()
            .any(|o| o.kind == OperationKind::Append && o.action == mail_model::ActionKind::Send),
        "the copy for bob's Sent folder: {bobs:#?}"
    );
    assert!(
        bobs.iter().any(|o| o.kind == OperationKind::RemoveCopy),
        "bob's draft copy goes after sending"
    );
    assert!(bed.core.get_draft(draft.id.clone()).await.is_err(), "sent");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_version_waiting_for_the_old_drafts_folder_never_gets_there() {
    let bed = bed().await;
    let bob = add_bob(&bed, true).await;
    let draft = written(&bed, "Waiting").await;
    // Alice's server takes no writes now: her version waits in the outbox.
    bed.server
        .with(|s| s.faults.writer_connect = Some(BackendError::ConnectionRefused));
    bed.core.close_draft(draft.id.clone()).await.expect("close");
    let waiting = bed
        .until("an append waiting", || async {
            operations(&bed, bed.account)
                .await
                .into_iter()
                .find(|o| o.kind == OperationKind::Append)
        })
        .await;
    bed.core
        .set_draft_sender(draft.id.clone(), default_identity(&bed, bob).await)
        .await
        .expect("move");
    assert!(
        operations(&bed, bed.account)
            .await
            .iter()
            .all(|o| o.id != waiting.id),
        "the waiting version is cancelled"
    );
    let appends_before = bed
        .server
        .read(|s| s.writes.iter().filter(|w| **w == "APPEND").count());
    bed.server.with(|s| s.faults.writer_connect = None);
    bed.core.close_draft(draft.id.clone()).await.expect("close");
    settled(&bed, bob).await;
    settled(&bed, bed.account).await;
    let appends = bed
        .server
        .read(|s| s.writes.iter().filter(|w| **w == "APPEND").count());
    assert_eq!(
        appends - appends_before,
        1,
        "only bob's version was appended"
    );
    assert_eq!(
        bed.core
            .get_draft(draft.id.clone())
            .await
            .expect("draft")
            .server,
        DraftServerState::Saved
    );
    assert!(
        operations(&bed, bed.account)
            .await
            .iter()
            .all(|o| o.kind != OperationKind::Append),
        "nothing for alice's folder"
    );
}

/// Stage 31: two sends of one draft at the same time (two windows) are one send, and the second
/// does not take the frozen files away from the first.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn two_sends_of_a_draft_at_once_send_it_once() {
    let bed = bed().await;
    for n in 0..5 {
        let subject = format!("Twice {n}");
        let draft = written(&bed, &subject).await;
        let (one, two) = tokio::join!(
            bed.core.send_draft(draft.id.clone(), format!("one-{n}")),
            bed.core.send_draft(draft.id.clone(), format!("two-{n}")),
        );
        let operations: Vec<_> = [one, two]
            .into_iter()
            .filter_map(|r| r.ok().map(|mail| mail.operation_id))
            .collect();
        assert!(!operations.is_empty());
        assert!(operations.iter().all(|o| *o == operations[0]));
        sent(&bed, bed.account, &subject).await;
        submitted(&bed, &subject);
    }
}

/// Stage 31: the messages of a move or copy between accounts are fetched without holding up a
/// send.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_slow_transfer_does_not_hold_up_sending() {
    let bed = bed().await;
    let bob = add_bob(&bed, true).await;
    let folder = async |account, path: &str| {
        bed.core
            .list_mailboxes(account)
            .await
            .expect("mailboxes")
            .into_iter()
            .find(|m| m.path == path)
            .expect("folder")
            .id
    };
    let inbox = folder(bed.account, "INBOX").await;
    let target = folder(bob, "Archive").await;
    bed.server
        .with(|s| s.faults.body_delay = Duration::from_secs(3));
    bed.server.deliver("INBOX", 1, false);
    let message = bed
        .until("the message", || async {
            let page = bed.core.list_messages(inbox, None, 10).await.ok()?;
            page.items.first().map(|m| m.id)
        })
        .await;
    let core = bed.core.clone();
    let transfer = tokio::spawn(async move {
        core.transfer_messages(
            vec![mail_model::MessageRef {
                mailbox_id: inbox,
                message_id: message,
            }],
            target,
            mail_model::TransferMode::Copy,
            "slow".into(),
        )
        .await
    });
    tokio::time::sleep(Duration::from_millis(300)).await;
    let draft = written(&bed, "Meanwhile").await;
    bed.core
        .send_draft(draft.id.clone(), "meanwhile".into())
        .await
        .expect("send");
    assert!(!transfer.is_finished(), "still fetching");
    let result = transfer.await.expect("task").expect("transfer");
    assert_eq!(result.queued, 1);
    settled(&bed, bob).await;
    assert_eq!(
        bed.server.read(|s| s.mailboxes["Archive"].messages.len()),
        1,
        "the copy arrived"
    );
}

/// Stage 31: the settings sync gives an account the id it has in the folder; its tasks stop and
/// start again, and what waits in the outbox goes on without another action.
#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn waiting_operations_go_on_after_the_account_was_matched() {
    let bed = bed().await;
    let draft = written(&bed, "Matched").await;
    bed.server
        .with(|s| s.faults.writer_connect = Some(BackendError::ConnectionRefused));
    bed.core.close_draft(draft.id.clone()).await.expect("close");
    bed.until("an append waiting", || async {
        operations(&bed, bed.account)
            .await
            .into_iter()
            .find(|o| o.kind == OperationKind::Append)
    })
    .await;
    // The same id stands for the new one: only the restart of the tasks matters here.
    bed.core.rekeyed_account(bed.account, bed.account).await;
    bed.server.with(|s| s.faults.writer_connect = None);
    settled(&bed, bed.account).await;
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn read_only_accounts_unknown_addresses_and_drafts_on_their_way_are_refused() {
    let bed = bed().await;
    let bob = add_bob(&bed, false).await;
    let bob_identity = default_identity(&bed, bob).await;
    let draft = written(&bed, "Stays").await;
    let err = bed
        .core
        .set_draft_sender(draft.id.clone(), bob_identity)
        .await
        .expect_err("read-only");
    assert!(
        matches!(&err, CoreError::Action(ActionError::ReadOnly(a)) if *a == bob),
        "{err}"
    );
    assert_eq!(err.code(), ErrorCode::ReadOnly);
    let err = bed
        .core
        .set_draft_sender(draft.id.clone(), mail_model::IdentityId(9_999))
        .await
        .expect_err("unknown");
    assert_eq!(err.code(), ErrorCode::InvalidArgument);
    let kept = bed.core.get_draft(draft.id.clone()).await.expect("draft");
    assert_eq!(kept.account_id, bed.account);
    assert_eq!(kept.identity_id, draft.identity_id);

    // Scheduled (frozen until it goes out): it stays with alice.
    bed.core
        .set_writes_enabled(bob, true)
        .await
        .expect("writes");
    let at = crate::clock::Clock::now_ms(&crate::clock::SystemClock) + 3_600_000;
    bed.core
        .schedule_send(draft.id.clone(), "later".into(), at)
        .await
        .expect("scheduled");
    let err = bed
        .core
        .set_draft_sender(draft.id.clone(), bob_identity)
        .await
        .expect_err("scheduled");
    assert_eq!(err.code(), ErrorCode::SendInProgress);
    // Taken back to edit it, it can move.
    bed.core
        .cancel_send(draft.id.clone())
        .await
        .expect("cancel");
    let moved = bed
        .core
        .set_draft_sender(draft.id.clone(), bob_identity)
        .await
        .expect("move");
    assert_eq!(moved.account_id, bob);
}

/// A signature made from text, for the identity defaults.
async fn signature(bed: &Bed, name: &str, text: &str) -> SignatureId {
    bed.core
        .save_signature(SignatureInput {
            id: None,
            name: name.into(),
            html: format!("<p>{text}</p>"),
        })
        .await
        .expect("signature")
        .signature
        .id
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_signature_follows_the_new_address_unless_the_draft_chose_one() {
    let bed = bed().await;
    let bob = add_bob(&bed, true).await;
    let alice_identity = default_identity(&bed, bed.account).await;
    let bob_identity = default_identity(&bed, bob).await;
    let alices = signature(&bed, "Alice", "Alice signs").await;
    let bobs = signature(&bed, "Bob", "Bob signs").await;
    bed.core
        .set_identity_signature_defaults(alice_identity, Some(alices.clone()), None)
        .await
        .expect("alice's default");
    bed.core
        .set_identity_signature_defaults(bob_identity, Some(bobs), None)
        .await
        .expect("bob's default");

    // The default: bob's after the move.
    let follows = written(&bed, "Default signature").await;
    // Chosen in the draft: it stays.
    let chosen = written(&bed, "Chosen signature").await;
    let chosen = bed
        .core
        .save_draft(
            chosen.id.clone(),
            DraftUpdate {
                signature_id: Some(alices),
                ..update(&chosen, "Chosen signature")
            },
        )
        .await
        .expect("choose");
    // None chosen: none after the move either.
    let none = written(&bed, "No signature").await;
    let none = bed
        .core
        .save_draft(
            none.id.clone(),
            DraftUpdate {
                include_signature: false,
                ..update(&none, "No signature")
            },
        )
        .await
        .expect("none");
    for draft in [&follows, &chosen, &none] {
        let moved = bed
            .core
            .set_draft_sender(draft.id.clone(), bob_identity)
            .await
            .expect("move");
        assert_eq!(moved.signature_id, draft.signature_id, "the choice stays");
        assert_eq!(moved.include_signature, draft.include_signature);
        bed.core
            .send_draft(draft.id.clone(), format!("send-{}", draft.id))
            .await
            .expect("send");
    }
    for subject in ["Default signature", "Chosen signature", "No signature"] {
        sent(&bed, bob, subject).await;
    }
    let message = submitted(&bed, "Default signature");
    assert!(
        message.contains("Bob signs") && !message.contains("Alice signs"),
        "{message}"
    );
    let message = submitted(&bed, "Chosen signature");
    assert!(
        message.contains("Alice signs") && !message.contains("Bob signs"),
        "{message}"
    );
    let message = submitted(&bed, "No signature");
    assert!(!message.contains("signs"), "{message}");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_moved_reply_marks_and_archives_its_original_where_it_lies() {
    let bed = bed().await;
    bed.core
        .set_compose_settings(ComposeSettings {
            send_delay_seconds: 0,
            archive_on_reply: true,
            ..ComposeSettings::default()
        })
        .await
        .expect("settings");
    bed.server.deliver("INBOX", 1, false);
    let bob = add_bob(&bed, true).await;
    let inbox = bed
        .core
        .list_mailboxes(bed.account)
        .await
        .expect("mailboxes")
        .into_iter()
        .find(|m| m.role == MailboxRole::Inbox)
        .expect("inbox")
        .id;
    let original = bed
        .until("the message in alice's inbox", || async {
            bed.core
                .list_messages(inbox, None, 10)
                .await
                .ok()?
                .items
                .into_iter()
                .next()
                .map(|i| i.id)
        })
        .await;
    let reply = bed
        .core
        .create_draft(NewDraft::Reply {
            message_id: original,
            language: mail_model::QuoteLanguage::En,
        })
        .await
        .expect("reply");
    assert!(reply.archive_original);
    assert_eq!(
        reply.account_id, bed.account,
        "a reply starts where its mail is"
    );
    let moved = bed
        .core
        .set_draft_sender(reply.id.clone(), default_identity(&bed, bob).await)
        .await
        .expect("move");
    assert!(moved.archive_original, "send options stay");
    assert_eq!(moved.original_message_id, Some(original));
    let subject = moved.subject.clone();
    bed.core
        .send_draft(reply.id.clone(), "send-reply".into())
        .await
        .expect("send");
    sent(&bed, bob, &subject).await;
    let message = submitted(&bed, &subject);
    assert!(
        message.contains("In-Reply-To: <"),
        "the reply's references stay: {message}"
    );
    settled(&bed, bed.account).await;
    settled(&bed, bob).await;
    let alices = operations(&bed, bed.account).await;
    assert!(
        alices
            .iter()
            .any(|o| o.kind == OperationKind::SetFlag && o.message_id == Some(original)),
        "\\Answered on alice's original: {alices:#?}"
    );
    assert!(
        alices
            .iter()
            .any(|o| o.kind == OperationKind::Move && o.action == mail_model::ActionKind::Archive),
        "archived in alice's account: {alices:#?}"
    );
    let bobs = operations(&bed, bob).await;
    assert!(
        bobs.iter()
            .all(|o| o.kind != OperationKind::SetFlag && o.kind != OperationKind::Move),
        "nothing of the original in bob's outbox: {bobs:#?}"
    );
}
