//! Stage 29 (decision 0097) in the store: a draft moves to another account when an address of
//! that account is chosen in "From". Everything the user wrote stays; the old account's queued
//! appends go, its copy in the Drafts folder is removed through its outbox, a version still on
//! its way there is removed when it arrives; read-only targets, unknown identities and frozen
//! drafts are refused. A reply sent from the new account answers and archives its original in
//! the account the original lies in.

use mail_model::{
    AccountId, ActionError, AppendSource, ComposeFormat, DraftError, DraftFile, DraftId, DraftKind,
    DraftState, Flag, IdentityId, IdentityInput, MailboxRole, OperationKind, OperationPayload,
    OriginalRef, QuotePosition, SendJob, SendPhase, ServerCopy, SignatureId, UidValidity,
};

use crate::test_support::{Fixture, UV, all_ids, fixture, header, new_account, remote};
use crate::{DraftContent, NewDraftRow, OperationResult, Store, StoreError, StoredDraft};

const D: i64 = 1_764_000_000;

/// Alice (the fixture's account, writes on) with Drafts and the original `1@move` in her inbox.
async fn alice() -> Fixture {
    let f = fixture().await;
    f.store
        .set_writes_enabled(f.account, true)
        .await
        .expect("writes on");
    f.store
        .store_headers(f.inbox, UV, vec![header(1, D, Some("1@move"))], None)
        .await
        .expect("original");
    f.store
        .sync_mailboxes(
            f.account,
            vec![
                remote("INBOX", &[]),
                remote("Archive", &["\\Archive"]),
                remote("Sent", &["\\Sent"]),
                remote("Drafts", &["\\Drafts"]),
            ],
        )
        .await
        .expect("drafts folder");
    f
}

/// Bob, a second account with INBOX, Sent and Drafts; writes as given.
async fn add_bob(store: &Store, writes: bool) -> AccountId {
    let account = store
        .insert_account(new_account(2, "bob@example.net"))
        .await
        .expect("account")
        .id;
    store
        .sync_mailboxes(
            account,
            vec![
                remote("INBOX", &[]),
                remote("Sent", &["\\Sent"]),
                remote("Drafts", &["\\Drafts"]),
            ],
        )
        .await
        .expect("mailboxes");
    store
        .set_writes_enabled(account, writes)
        .await
        .expect("writes");
    account
}

async fn identity_of(store: &Store, account: AccountId) -> IdentityId {
    store.identities(account).await.expect("identities")[0].id
}

/// A reply in alice's account with everything a draft can carry.
async fn reply(f: &Fixture, n: u128) -> StoredDraft {
    let identity = identity_of(&f.store, f.account).await;
    let id = DraftId::from_random(n);
    let original = mail_model::MessageId(all_ids(&f.store, f.inbox, 10).await[0]);
    f.store
        .create_draft(NewDraftRow {
            id: id.clone(),
            account: f.account,
            identity: Some(identity),
            kind: DraftKind::Reply,
            message_id_header: format!("draft-{n}@example.org"),
            original: Some(original),
            original_message_id_header: Some("1@move".into()),
            in_reply_to: Some("1@move".into()),
            references: vec!["0@move".into(), "1@move".into()],
            content: DraftContent {
                identity: Some(identity),
                to: vec![mail_model::Address {
                    name: Some("Carol".into()),
                    email: "carol@example.org".into(),
                }],
                cc: vec![mail_model::Address {
                    name: None,
                    email: "dave@example.org".into(),
                }],
                bcc: vec![mail_model::Address {
                    name: None,
                    email: "hidden@example.org".into(),
                }],
                subject: "Re: Plan".into(),
                format: ComposeFormat::Html,
                body_html: "<p>Einverstanden</p>".into(),
                body_text: String::new(),
                include_quote: true,
                quote_position: QuotePosition::Below,
                include_signature: true,
                signature: Some(SignatureId::from_random(7)),
            },
            quote_html: Some("<blockquote><p>Plan?</p></blockquote>".into()),
            quote_text: Some("> Plan?".into()),
            attachments: vec![DraftFile {
                id: "1".into(),
                file_name: "Plan.pdf".into(),
                mime: "application/pdf".into(),
                size: 3,
                sha256: "00".into(),
                file: format!("drafts/{id}/1"),
                content_id: None,
            }],
            server_copy: None,
            kept_original: None,
            now: D * 1000,
        })
        .await
        .expect("create draft")
}

/// The draft's append confirmed with a copy at `uid` of its account's Drafts folder.
async fn saved_on_server(store: &Store, draft: &StoredDraft, uid: u32) -> ServerCopy {
    let change = store
        .enqueue_draft_save(draft.id.clone(), format!("save-{uid}"))
        .await
        .expect("save")
        .expect("queued");
    let op = change.operations[0].clone();
    let OperationPayload::Append { target, .. } = &op.payload else {
        panic!("{op:?}");
    };
    let copy = ServerCopy {
        mailbox: target.clone(),
        uid_validity: UidValidity(9),
        uid,
        message_id_header: draft.message_id_header.clone(),
    };
    let mut payload = op.payload.clone();
    if let OperationPayload::Append { source, .. } = &mut payload {
        *source = AppendSource::Draft {
            draft: draft.id.clone(),
            revision: Some(draft.revision),
        };
    }
    store
        .begin_operations(vec![(op.id, payload)])
        .await
        .expect("begin");
    store
        .finish_operations(vec![(
            op.id,
            OperationResult::Appended {
                copy: Some(copy.clone()),
            },
        )])
        .await
        .expect("appended");
    copy
}

fn kinds(ops: &[crate::StoredOperation]) -> Vec<&'static str> {
    ops.iter().map(|o| o.payload.kind().as_str()).collect()
}

#[tokio::test]
async fn a_draft_moves_to_another_account_with_everything_but_its_server_copy() {
    let f = alice().await;
    let bob = add_bob(&f.store, true).await;
    let bob_identity = identity_of(&f.store, bob).await;
    let draft = reply(&f, 1).await;
    let draft = f
        .store
        .set_draft_send_options(draft.id.clone(), true, true, Some(D * 1000 + 99))
        .await
        .expect("send options");
    let copy = saved_on_server(&f.store, &draft, 41).await;
    // A newer version waits for alice's Drafts folder.
    let edited = f
        .store
        .save_draft(
            draft.id.clone(),
            DraftContent {
                identity: draft.identity,
                to: draft.to.clone(),
                cc: draft.cc.clone(),
                bcc: draft.bcc.clone(),
                subject: draft.subject.clone(),
                format: draft.format,
                body_html: "<p>Einverstanden, bis morgen</p>".into(),
                body_text: String::new(),
                include_quote: draft.include_quote,
                quote_position: draft.quote_position,
                include_signature: draft.include_signature,
                signature: draft.signature.clone(),
            },
        )
        .await
        .expect("edit");
    let queued = f
        .store
        .enqueue_draft_save(draft.id.clone(), "save-new".into())
        .await
        .expect("save")
        .expect("queued")
        .operations[0]
        .id;

    let (moved, change) = f
        .store
        .move_draft(
            draft.id.clone(),
            bob_identity,
            "moved-1@example.net".into(),
            "move-1".into(),
        )
        .await
        .expect("move");

    // Everything the user wrote and chose stays; account, sender and Message-ID are bob's.
    assert_eq!(moved.id, draft.id);
    assert_eq!(moved.account, bob);
    assert_eq!(moved.identity, Some(bob_identity));
    assert_eq!(moved.message_id_header, "moved-1@example.net");
    assert_eq!(moved.state, DraftState::Editing);
    assert_eq!(moved.revision, edited.revision + 1, "a new version");
    assert!(moved.server_copy.is_none() && moved.server_revision.is_none());
    assert_eq!(
        (
            &moved.kind,
            &moved.to,
            &moved.cc,
            &moved.bcc,
            &moved.subject,
            &moved.body_html
        ),
        (
            &edited.kind,
            &edited.to,
            &edited.cc,
            &edited.bcc,
            &edited.subject,
            &edited.body_html
        )
    );
    assert_eq!(moved.attachments, edited.attachments);
    assert_eq!(
        (&moved.quote_html, &moved.quote_text, moved.quote_position),
        (
            &edited.quote_html,
            &edited.quote_text,
            edited.quote_position
        )
    );
    assert_eq!(
        (
            &moved.in_reply_to,
            &moved.references,
            &moved.original_message_id_header,
            moved.original
        ),
        (
            &edited.in_reply_to,
            &edited.references,
            &edited.original_message_id_header,
            edited.original
        )
    );
    assert_eq!(moved.signature, Some(SignatureId::from_random(7)));
    assert!(moved.include_signature);
    assert_eq!(
        (
            moved.archive_original,
            moved.request_receipt,
            moved.follow_up_at
        ),
        (true, true, Some(D * 1000 + 99))
    );

    // Alice's outbox: the waiting version is cancelled, her copy is removed; both lists are told.
    assert_eq!(change.account, f.account);
    assert_eq!(change.removed, [queued]);
    assert_eq!(kinds(&change.operations), ["remove_copy"]);
    assert_eq!(
        change.operations[0].payload,
        OperationPayload::RemoveCopy { copy }
    );
    assert_eq!(change.drafts, std::slice::from_ref(&draft.id));
    assert!(
        change.drafts_removed.is_empty(),
        "the open composer keeps it"
    );
    assert_eq!(change.others.len(), 1);
    assert_eq!(change.others[0].account, bob);
    assert_eq!(change.others[0].drafts, std::slice::from_ref(&draft.id));
    assert_eq!(
        kinds(&f.store.pending_operations(f.account).await.expect("ops")),
        ["remove_copy"]
    );
    assert!(
        f.store
            .drafts(f.account, 10)
            .await
            .expect("list")
            .is_empty()
    );
    let listed: Vec<DraftId> = f
        .store
        .drafts(bob, 10)
        .await
        .expect("list")
        .into_iter()
        .map(|d| d.id)
        .collect();
    assert_eq!(listed, std::slice::from_ref(&draft.id));

    // The next save goes to bob's Drafts folder under the new Message-ID.
    let save = f
        .store
        .enqueue_draft_save(draft.id.clone(), "save-bob".into())
        .await
        .expect("save")
        .expect("queued");
    assert_eq!(save.account, bob);
    match &save.operations[0].payload {
        OperationPayload::Append {
            target,
            message_id_header,
            ..
        } => {
            assert_eq!(target.name, "Drafts");
            assert_eq!(
                Some(target.clone()),
                f.store
                    .mailbox_with_role(bob, MailboxRole::Drafts)
                    .await
                    .expect("read")
            );
            assert_eq!(message_id_header, "moved-1@example.net");
        }
        other => panic!("{other:?}"),
    }
    assert!(
        f.store
            .draft_for_message(f.account, draft.message_id_header.clone())
            .await
            .expect("read")
            .is_none(),
        "alice's old copy is no draft of hers any more"
    );
}

#[tokio::test]
async fn a_version_on_its_way_to_the_old_account_is_removed_when_it_arrives() {
    let f = alice().await;
    let bob = add_bob(&f.store, true).await;
    let bob_identity = identity_of(&f.store, bob).await;
    let alice_identity = identity_of(&f.store, f.account).await;
    let draft = reply(&f, 2).await;
    let op = f
        .store
        .enqueue_draft_save(draft.id.clone(), "save".into())
        .await
        .expect("save")
        .expect("queued")
        .operations[0]
        .clone();
    f.store
        .begin_operations(vec![(op.id, op.payload.clone())])
        .await
        .expect("in flight");
    let (_, change) = f
        .store
        .move_draft(
            draft.id.clone(),
            bob_identity,
            "moved-2@example.net".into(),
            "move-2".into(),
        )
        .await
        .expect("move");
    assert!(
        change.removed.is_empty(),
        "one in flight cannot be taken back"
    );
    assert!(change.operations.is_empty(), "no copy yet to remove");

    // It arrives in alice's Drafts folder: not the draft's copy, removed again.
    let arrived = ServerCopy {
        mailbox: f
            .store
            .mailbox_with_role(f.account, MailboxRole::Drafts)
            .await
            .expect("read")
            .expect("drafts"),
        uid_validity: UidValidity(9),
        uid: 7,
        message_id_header: draft.message_id_header.clone(),
    };
    let finished = f
        .store
        .finish_operations(vec![(
            op.id,
            OperationResult::Appended {
                copy: Some(arrived.clone()),
            },
        )])
        .await
        .expect("finish")
        .expect("change");
    assert!(
        finished.operations.iter().any(|o| o.payload
            == OperationPayload::RemoveCopy {
                copy: arrived.clone()
            }),
        "{finished:#?}"
    );
    let stored = f
        .store
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("draft");
    assert!(stored.server_copy.is_none(), "bob's draft has no copy yet");
    assert_eq!(stored.account, bob);

    // Moved there and back while a version was on its way: the draft is alice's again, but under
    // another Message-ID, so the version that arrives is not its copy either.
    let second = reply(&f, 3).await;
    let op = f
        .store
        .enqueue_draft_save(second.id.clone(), "save-3".into())
        .await
        .expect("save")
        .expect("queued")
        .operations[0]
        .clone();
    f.store
        .begin_operations(vec![(op.id, op.payload.clone())])
        .await
        .expect("in flight");
    f.store
        .move_draft(
            second.id.clone(),
            bob_identity,
            "there@example.net".into(),
            "move-3".into(),
        )
        .await
        .expect("there");
    let (back, _) = f
        .store
        .move_draft(
            second.id.clone(),
            alice_identity,
            "back@example.org".into(),
            "move-4".into(),
        )
        .await
        .expect("back");
    assert_eq!(back.account, f.account);
    let arrived = ServerCopy {
        uid: 8,
        message_id_header: second.message_id_header.clone(),
        ..arrived
    };
    let finished = f
        .store
        .finish_operations(vec![(
            op.id,
            OperationResult::Appended {
                copy: Some(arrived.clone()),
            },
        )])
        .await
        .expect("finish")
        .expect("change");
    assert!(
        finished.operations.iter().any(|o| o.payload
            == OperationPayload::RemoveCopy {
                copy: arrived.clone()
            }),
        "{finished:#?}"
    );
    assert!(
        f.store
            .draft(second.id.clone())
            .await
            .expect("read")
            .expect("draft")
            .server_copy
            .is_none()
    );
}

/// Stage 31: a message built from an older version of the draft, or for the account the draft has
/// left, is not queued.
#[tokio::test]
async fn a_send_built_from_another_version_of_the_draft_is_not_queued() {
    let f = alice().await;
    let bob = add_bob(&f.store, true).await;
    let bob_identity = identity_of(&f.store, bob).await;
    let draft = reply(&f, 5).await;
    let options = f
        .store
        .set_draft_send_options(draft.id.clone(), true, false, None)
        .await
        .expect("change");
    let (moved, _) = f
        .store
        .move_draft(
            draft.id.clone(),
            bob_identity,
            "moved-5@example.net".into(),
            "move-5".into(),
        )
        .await
        .expect("move");
    for old in [&draft, &options] {
        let err = f
            .store
            .enqueue_send(
                draft.id.clone(),
                Some(old.version()),
                job(&draft.id, None),
                None,
                "send-old".into(),
            )
            .await
            .expect_err("another version");
        assert!(
            matches!(err, StoreError::Draft(DraftError::Changed(_))),
            "{err}"
        );
    }
    let now = f
        .store
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("draft");
    assert_eq!((now.state, now.outgoing), (DraftState::Editing, None));
    let change = f
        .store
        .enqueue_send(
            draft.id.clone(),
            Some(moved.version()),
            job(&draft.id, None),
            None,
            "send-new".into(),
        )
        .await
        .expect("send");
    assert_eq!(change.account, bob);
}

#[tokio::test]
async fn read_only_targets_unknown_identities_and_frozen_drafts_are_refused() {
    let f = alice().await;
    let bob = add_bob(&f.store, false).await;
    let bob_identity = identity_of(&f.store, bob).await;
    let draft = reply(&f, 4).await;
    let copy = saved_on_server(&f.store, &draft, 42).await;

    let err = f
        .store
        .move_draft(
            draft.id.clone(),
            bob_identity,
            "x@example.net".into(),
            "move-ro".into(),
        )
        .await
        .expect_err("read-only");
    assert!(
        matches!(err, StoreError::Action(ActionError::ReadOnly(account)) if account == bob),
        "{err}"
    );
    let err = f
        .store
        .move_draft(
            draft.id.clone(),
            IdentityId(9_999),
            "x@example.net".into(),
            "move-unknown".into(),
        )
        .await
        .expect_err("unknown");
    assert!(
        matches!(err, StoreError::Draft(DraftError::NoIdentity(_))),
        "{err}"
    );
    let kept = f
        .store
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("draft");
    assert_eq!(kept.account, f.account);
    assert_eq!(kept.message_id_header, draft.message_id_header);
    assert_eq!(kept.server_copy, Some(copy.clone()));
    assert!(
        f.store
            .pending_operations(f.account)
            .await
            .expect("ops")
            .is_empty(),
        "nothing recorded"
    );

    // Another address of the same account: only the sender changes; the copy stays the draft's.
    let second = f
        .store
        .add_identity(
            f.account,
            IdentityInput {
                email: "alice.work@example.org".into(),
                name: "Alice at work".into(),
                reply_to: None,
            },
        )
        .await
        .expect("identity");
    let (same, change) = f
        .store
        .move_draft(
            draft.id.clone(),
            second.id,
            "unused@example.org".into(),
            "move-same".into(),
        )
        .await
        .expect("same account");
    assert_eq!(same.account, f.account);
    assert_eq!(same.identity, Some(second.id));
    assert_eq!(same.message_id_header, draft.message_id_header);
    assert_eq!(same.server_copy, Some(copy));
    assert_eq!(same.revision, kept.revision + 1);
    assert!(change.operations.is_empty() && change.others.is_empty());

    // Frozen for sending (or scheduled): it stays where it is.
    f.store.set_writes_enabled(bob, true).await.expect("writes");
    f.store
        .enqueue_send(
            draft.id.clone(),
            None,
            job(&draft.id, None),
            Some(D * 1000 + 3_600_000),
            "send".into(),
        )
        .await
        .expect("scheduled");
    let err = f
        .store
        .move_draft(
            draft.id.clone(),
            bob_identity,
            "x@example.net".into(),
            "move-frozen".into(),
        )
        .await
        .expect_err("frozen");
    assert!(
        matches!(err, StoreError::Draft(DraftError::Sending(_))),
        "{err}"
    );
}

fn job(draft: &DraftId, original_account: Option<AccountId>) -> SendJob {
    SendJob {
        draft: draft.clone(),
        message_id_header: "moved@example.net".into(),
        from: "bob@example.net".into(),
        recipients: vec!["carol@example.org".into()],
        file: format!("outgoing/{draft}/message.eml"),
        sent_file: format!("outgoing/{draft}/sent.eml"),
        subject: "Re: Plan".into(),
        to: Vec::new(),
        recipient_count: 1,
        server_saves_sent: false,
        original: Some(OriginalRef {
            message_id_header: "1@move".into(),
            forwarded: false,
            account: original_account,
        }),
        phase: SendPhase::Submit,
        checks: 0,
        scheduled: false,
        archive_original: true,
        archive_missing: false,
        receipt_for: None,
        follow_up_at: None,
        redirect: false,
    }
}

/// Moves alice's reply `n` to bob and sends it from there; returns the confirmed change.
async fn sent_from_bob(f: &Fixture, bob: AccountId, n: u128) -> crate::OutboxChange {
    let draft = reply(f, n).await;
    let (moved, _) = f
        .store
        .move_draft(
            draft.id.clone(),
            identity_of(&f.store, bob).await,
            format!("moved-{n}@example.net"),
            format!("move-{n}"),
        )
        .await
        .expect("move");
    let change = f
        .store
        .enqueue_send(
            moved.id.clone(),
            None,
            job(&moved.id, Some(f.account)),
            None,
            format!("send-{n}"),
        )
        .await
        .expect("send");
    let op = change.operations[0].clone();
    f.store
        .begin_operations(vec![(op.id, op.payload.clone())])
        .await
        .expect("begin");
    f.store
        .finish_operations(vec![(
            op.id,
            OperationResult::Sent {
                copy_on_server: false,
            },
        )])
        .await
        .expect("sent")
        .expect("change")
}

#[tokio::test]
async fn a_moved_reply_answers_and_archives_its_original_where_it_lies() {
    let f = alice().await;
    let bob = add_bob(&f.store, true).await;
    let change = sent_from_bob(&f, bob, 5).await;

    // Bob's outbox files the copy in his Sent folder; nothing of the original there.
    let bobs = f.store.pending_operations(bob).await.expect("ops");
    assert_eq!(kinds(&bobs), ["append"], "{bobs:#?}");
    let sent_box = f
        .store
        .mailbox_with_role(bob, MailboxRole::Sent)
        .await
        .expect("read")
        .expect("sent");
    assert!(matches!(
        &bobs[0].payload,
        OperationPayload::Append { target, .. } if *target == sent_box
    ));
    // Alice's outbox: \Answered on the original, then it moves to her archive.
    let alices = f.store.pending_operations(f.account).await.expect("ops");
    assert_eq!(kinds(&alices), ["set_flag", "move"], "{alices:#?}");
    assert!(matches!(
        &alices[0].payload,
        OperationPayload::SetFlag {
            flag: Flag::Answered,
            value: true,
            ..
        }
    ));
    match &alices[1].payload {
        OperationPayload::Move { target, .. } => assert_eq!(target.mailbox_id, f.archive),
        other => panic!("{other:?}"),
    }
    assert_ne!(alices[1].batch, bobs[0].batch, "a batch of alice's own");
    // Both accounts hear of their part.
    let others: Vec<AccountId> = change.others.iter().map(|c| c.account).collect();
    assert!(
        others.iter().all(|a| *a == f.account) && others.len() == 2,
        "{others:?}"
    );
    assert!(
        change.others.iter().any(|c| c.mailboxes.contains(&f.inbox)),
        "the inbox changed"
    );

    // With alice read-only meanwhile, the send still counts and nothing is recorded for her.
    let f = alice().await;
    let bob = add_bob(&f.store, true).await;
    f.store
        .set_writes_enabled(f.account, false)
        .await
        .expect("read-only");
    let change = sent_from_bob(&f, bob, 6).await;
    assert!(change.others.is_empty(), "{change:#?}");
    assert!(
        f.store
            .pending_operations(f.account)
            .await
            .expect("ops")
            .is_empty()
    );
    let sent = change
        .operations
        .iter()
        .find(|o| o.payload.kind() == OperationKind::Send)
        .expect("the send");
    assert_eq!(sent.state, mail_model::OperationState::Confirmed);
}
