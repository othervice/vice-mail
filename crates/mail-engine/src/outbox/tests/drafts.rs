//! Draft versions on the server (decision 0018) against the in-memory server: a copy that could
//! not be removed is a failed operation.

use mail_model::{
    BackendError, ComposeFormat, DraftId, DraftKind, OperationKind, OperationState, QuotePosition,
};
use mail_store::{DraftContent, NewDraftRow, StoredDraft, StoredOperation};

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
