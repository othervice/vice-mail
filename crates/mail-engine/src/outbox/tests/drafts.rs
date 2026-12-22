//! Draft versions on the server (decision 0018) against the in-memory server: a copy that could
//! not be removed is a failed operation, and a version that did not reach the server is only sent
//! again while the draft is still the one it was recorded for.

use std::sync::atomic::Ordering;

use mail_model::{
    AccountId, BackendError, ComposeFormat, DraftId, DraftKind, MailAction, OperationKind,
    OperationState, QuotePosition, SendJob, SendPhase, ServerSettings,
};
use mail_store::{DraftContent, NewAccount, NewDraftRow, StoredDraft, StoredOperation};

use super::{Bed, FakeBox, lock};

/// A bed whose server has a Drafts folder.
async fn bed() -> Bed {
    let bed = Bed::new(0, true).await;
    lock(&bed.server).boxes.insert(
        "Drafts".into(),
        FakeBox {
            uid_validity: 7,
            uid_next: 1,
            ..FakeBox::default()
        },
    );
    bed.sync().await;
    bed
}

fn content(text: &str) -> DraftContent {
    DraftContent {
        identity: None,
        to: Vec::new(),
        cc: Vec::new(),
        bcc: Vec::new(),
        subject: "Plan".into(),
        format: ComposeFormat::Html,
        body_html: format!("<p>{text}</p>"),
        body_text: String::new(),
        include_quote: false,
        quote_position: QuotePosition::Above,
        include_signature: false,
        signature: None,
    }
}

async fn draft(bed: &Bed) -> StoredDraft {
    bed.store
        .create_draft(NewDraftRow {
            id: DraftId::from_random(1),
            account: bed.account,
            identity: None,
            kind: DraftKind::New,
            message_id_header: "draft@fake".into(),
            original: None,
            original_message_id_header: None,
            in_reply_to: None,
            references: Vec::new(),
            content: content("one"),
            quote_html: None,
            quote_text: None,
            attachments: Vec::new(),
            server_copy: None,
            kept_original: None,
            now: 1_764_000_000_000,
        })
        .await
        .expect("draft")
}

/// Queues the newest version for the Drafts folder and lets the worker run.
async fn save(bed: &Bed, draft: &StoredDraft, request: &str) -> StoredOperation {
    let change = bed
        .store
        .enqueue_draft_save(draft.id.clone(), request.into())
        .await
        .expect("save")
        .expect("queued");
    bed.outbox.changed(&change);
    change.operations[0].clone()
}

async fn stored(bed: &Bed, draft: &StoredDraft) -> StoredDraft {
    bed.store
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("draft")
}

/// A saved first version, and a second one whose connection breaks before the server stored it:
/// in flight, the server offline.
async fn cut_second_version(bed: &Bed) -> (StoredDraft, StoredOperation) {
    let draft = draft(bed).await;
    let first = save(bed, &draft, "save-1").await;
    bed.wait(first.id, OperationState::Confirmed).await;
    let edited = bed
        .store
        .save_draft(draft.id.clone(), content("two"))
        .await
        .expect("edit");
    lock(&bed.server).cut_before = Some("APPEND");
    let second = save(bed, &edited, "save-2").await;
    bed.wait(second.id, OperationState::InFlight).await;
    (edited, second)
}

/// The server is back; the version in flight is decided.
async fn decided(bed: &Bed, op: &StoredOperation) {
    bed.offline.store(false, Ordering::SeqCst);
    bed.outbox.wake(bed.account);
    bed.wait(op.id, OperationState::Confirmed).await;
}

#[tokio::test]
async fn a_version_that_did_not_arrive_is_sent_again_for_the_same_draft() {
    let bed = bed().await;
    let (draft, second) = cut_second_version(&bed).await;
    decided(&bed, &second).await;
    assert_eq!(
        lock(&bed.server).find("draft@fake"),
        [("Drafts".to_owned(), 2)],
        "the new version instead of the old one"
    );
    let now = stored(&bed, &draft).await;
    assert_eq!(now.server_copy.map(|c| c.uid), Some(2));
    bed.outbox.shutdown().await;
}

#[tokio::test]
async fn a_version_of_a_draft_moved_meanwhile_never_reaches_the_old_account() {
    let bed = bed().await;
    let (draft, second) = cut_second_version(&bed).await;
    let settings: ServerSettings = bed
        .store
        .account(bed.account)
        .await
        .expect("read")
        .expect("account")
        .imap;
    let other = AccountId::from_uuid(uuid::Uuid::new_v4());
    bed.store
        .insert_account(NewAccount {
            id: other,
            email: "b@fake.test".into(),
            display_name: "B".into(),
            imap: settings.clone(),
            smtp: settings,
            credential_ref: crate::credentials::CredentialRef::for_account(other).to_string(),
        })
        .await
        .expect("account");
    bed.store
        .set_writes_enabled(other, true)
        .await
        .expect("writes on");
    let identity = bed.store.identities(other).await.expect("identities")[0].id;
    bed.store
        .move_draft(
            draft.id.clone(),
            identity,
            "moved@fake".into(),
            "move".into(),
        )
        .await
        .expect("move");

    decided(&bed, &second).await;
    {
        let server = lock(&bed.server);
        assert!(server.find("moved@fake").is_empty(), "{:?}", server.boxes);
        assert_eq!(server.count("APPEND"), 2, "only the one that was cut");
    }
    let now = stored(&bed, &draft).await;
    assert_eq!((now.account, now.server_copy), (other, None));
    bed.outbox.shutdown().await;
}

#[tokio::test]
async fn a_version_of_a_draft_deleted_meanwhile_does_not_bring_it_back() {
    let bed = bed().await;
    let (_, second) = cut_second_version(&bed).await;
    // The first version, deleted from the Drafts folder as a message.
    let drafts = bed.mailbox("Drafts").await;
    bed.sync().await;
    let copy = bed
        .store
        .list_messages(drafts, None, 10)
        .await
        .expect("list")
        .items[0]
        .id;
    bed.outbox
        .apply(
            MailAction::Delete,
            vec![mail_model::MessageRef {
                mailbox_id: drafts,
                message_id: copy,
            }],
        )
        .await
        .expect("delete");

    decided(&bed, &second).await;
    assert_eq!(lock(&bed.server).count("APPEND"), 2);
    let deadline = tokio::time::Instant::now() + std::time::Duration::from_secs(10);
    while lock(&bed.server).find("draft@fake") != [("Trash".to_owned(), 1)] {
        assert!(tokio::time::Instant::now() < deadline, "not in the trash");
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    }
    bed.outbox.shutdown().await;
}

/// The second version did reach the server, but the draft was deleted as a message before the
/// outbox knew: that version goes, and the deleted one lies in the trash.
#[tokio::test]
async fn a_version_that_arrived_for_a_draft_deleted_meanwhile_is_removed() {
    let bed = bed().await;
    let draft = draft(&bed).await;
    let first = save(&bed, &draft, "save-1").await;
    bed.wait(first.id, OperationState::Confirmed).await;
    bed.sync().await;
    let edited = bed
        .store
        .save_draft(draft.id.clone(), content("two"))
        .await
        .expect("edit");
    lock(&bed.server).cut_after = Some("APPEND");
    let second = save(&bed, &edited, "save-2").await;
    while !bed.offline.load(Ordering::SeqCst) {
        tokio::time::sleep(std::time::Duration::from_millis(5)).await;
    }
    assert_eq!(lock(&bed.server).find("draft@fake").len(), 2);
    let drafts = bed.mailbox("Drafts").await;
    let copy = bed
        .store
        .list_messages(drafts, None, 10)
        .await
        .expect("list")
        .items[0]
        .id;
    let deleted = bed
        .outbox
        .apply(
            MailAction::Delete,
            vec![mail_model::MessageRef {
                mailbox_id: drafts,
                message_id: copy,
            }],
        )
        .await
        .expect("delete");
    let moved = bed.op_of(deleted.batch).await;

    decided(&bed, &second).await;
    bed.wait(moved.id, OperationState::Confirmed).await;
    let remove = bed
        .store
        .operations(bed.account, None, 10)
        .await
        .expect("operations")
        .into_iter()
        .find(|op| op.payload.kind() == OperationKind::RemoveCopy)
        .expect("its removal goes through the outbox");
    bed.wait(remove.id, OperationState::Confirmed).await;
    {
        let server = lock(&bed.server);
        assert_eq!(server.find("draft@fake"), [("Trash".to_owned(), 1)]);
        assert_eq!(server.count("APPEND"), 2, "nothing sent again");
    }
    bed.outbox.shutdown().await;
}

#[tokio::test]
async fn a_version_of_a_draft_being_sent_keeps_the_record_of_the_older_copy() {
    let bed = bed().await;
    let (draft, second) = cut_second_version(&bed).await;
    let before = stored(&bed, &draft).await.server_copy;
    assert_eq!(before.as_ref().map(|c| c.uid), Some(1));
    // Scheduled: far in the future.
    let job = SendJob {
        draft: draft.id.clone(),
        message_id_header: draft.message_id_header.clone(),
        from: "u@fake.test".into(),
        recipients: vec!["x@fake.test".into()],
        file: "outgoing/x/message.eml".into(),
        sent_file: "outgoing/x/sent.eml".into(),
        subject: "Plan".into(),
        to: Vec::new(),
        recipient_count: 1,
        server_saves_sent: false,
        original: None,
        phase: SendPhase::Submit,
        checks: 0,
        scheduled: true,
        archive_original: false,
        archive_missing: false,
        receipt_for: None,
        follow_up_at: None,
        redirect: false,
    };
    bed.store
        .enqueue_send(draft.id.clone(), None, job, Some(i64::MAX), "send".into())
        .await
        .expect("send");

    decided(&bed, &second).await;
    assert_eq!(lock(&bed.server).count("APPEND"), 2, "nothing appended");
    assert_eq!(
        stored(&bed, &draft).await.server_copy,
        before,
        "still known, so it is removed after sending"
    );
    bed.outbox.shutdown().await;
}

#[tokio::test]
async fn a_copy_the_server_does_not_remove_is_a_failed_operation() {
    let bed = bed().await;
    let draft = draft(&bed).await;
    let saved = save(&bed, &draft, "save").await;
    bed.wait(saved.id, OperationState::Confirmed).await;
    assert_eq!(
        lock(&bed.server).find("draft@fake"),
        [("Drafts".to_owned(), 1)]
    );

    lock(&bed.server).refuse.insert(
        "UID EXPUNGE",
        BackendError::Rejected("UID EXPUNGE: NO not now".into()),
    );
    let (_, change) = bed
        .store
        .delete_draft(draft.id.clone(), "discard".into())
        .await
        .expect("discard");
    let remove = change.operations[0].clone();
    assert_eq!(remove.payload.kind(), OperationKind::RemoveCopy);
    bed.outbox.changed(&change);
    let failed = bed.wait(remove.id, OperationState::Failed).await;
    assert_eq!(
        failed.last_error.map(|e| e.code),
        Some(mail_model::ErrorCode::ServerRejected)
    );

    // Retry once the server takes it: gone.
    lock(&bed.server).refuse.clear();
    bed.outbox.retry(remove.id).await.expect("retry");
    let again = bed
        .store
        .operations(bed.account, None, 10)
        .await
        .expect("operations")[0]
        .clone();
    bed.wait(again.id, OperationState::Confirmed).await;
    assert!(lock(&bed.server).find("draft@fake").is_empty());
    bed.outbox.shutdown().await;
}
