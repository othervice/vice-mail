//! Stage 10 in the store (decision 0023): the migration of the stage 5 text signature, the
//! signature pool with images, defaults per identity, the signature a draft resolves to,
//! templates, their change capture and applying them from the settings sync.

use std::sync::{Arc, Mutex, PoisonError};

use mail_model::{Address, DraftKind, SignatureId, SignatureKind, TemplateId};
use serde_json::{Value, json};

use crate::migrations::MIGRATIONS;
use crate::store::Schema;
use crate::test_support::{db_path, fixture, new_account};
use crate::{
    CaptureOutcome, CapturedChange, SignatureRow, Store, StoreOptions, StoredSignatureImage,
    SyncApply, SyncCapture, SyncRecordRow, TableWrite, TemplateRow,
};

/// Versions every change with a counter (unchanged content keeps its version, a gone row with
/// a stored record becomes a tombstone, a gone row without one is nothing).
#[derive(Default)]
struct Recorder {
    counter: Mutex<u64>,
}

impl SyncCapture for Recorder {
    fn capture(&self, changes: Vec<CapturedChange>) -> CaptureOutcome {
        let mut counter = self.counter.lock().unwrap_or_else(PoisonError::into_inner);
        let mut rows = Vec::new();
        for change in changes {
            let unchanged = change
                .stored
                .as_ref()
                .is_some_and(|s| s.content == change.current);
            if unchanged || (change.current.is_none() && change.stored.is_none()) {
                continue;
            }
            *counter += 1;
            rows.push(SyncRecordRow {
                deleted_version: change
                    .current
                    .is_none()
                    .then(|| change.stored.as_ref().map(|s| s.version.clone()))
                    .flatten(),
                kind: change.kind,
                id: change.id,
                content: change.current,
                version: format!("{:013}", *counter),
                synced_version: None,
            });
        }
        CaptureOutcome {
            rows,
            hlc_last: Some(format!("{:013}", *counter)),
        }
    }
}

fn sig(n: u128) -> SignatureId {
    SignatureId::from_random(n)
}

fn image(n: u32) -> StoredSignatureImage {
    StoredSignatureImage {
        id: n.to_string(),
        content_id: format!("sig-{n:032x}@signature"),
        file_name: format!("logo{n}.png"),
        mime: "image/png".into(),
        data_base64: "iVBORw0KGgo=".into(),
    }
}

fn row(
    id: &SignatureId,
    name: &str,
    html: &str,
    images: Vec<StoredSignatureImage>,
) -> SignatureRow {
    SignatureRow {
        id: id.clone(),
        name: name.into(),
        kind: SignatureKind::Editor,
        html: Some(html.into()),
        text: name.into(),
        images,
    }
}

#[tokio::test]
async fn the_text_signature_of_stage_5_becomes_a_signature_with_the_identity_uuid() {
    let dir = tempfile::TempDir::new().expect("dir");
    let path = db_path(&dir);
    let stage11 = Schema::from_vec(MIGRATIONS[..9].to_vec());
    let store = Store::open_with(&path, StoreOptions::default(), &stage11).expect("stage 11");
    let recorder = Arc::new(Recorder::default());
    let account = store
        .insert_account(new_account(1, "alice@example.org"))
        .await
        .expect("account")
        .id;
    // As stage 5 and 11 wrote it: the text in `identity.signature`, its sync record by the
    // identity's UUID (written here directly: today's capture reads the stage 10 columns).
    let uuid: String = store
        .write(|tx| {
            tx.execute(
                "UPDATE identity SET signature = 'Alice\nTel. 1' WHERE is_default = 1",
                [],
            )?;
            let uuid: String =
                tx.query_row("SELECT uuid FROM identity WHERE is_default = 1", [], |r| {
                    r.get(0)
                })?;
            tx.execute(
                "INSERT INTO sync_record (kind, id, version, content, updated_at)
                 VALUES ('signature', ?1, '0000000000000', json_object('text', 'Alice' || char(10) || 'Tel. 1'), 0)",
                [&uuid],
            )?;
            Ok(uuid)
        })
        .await
        .expect("stage 5 signature");
    let before = store
        .sync_record("signature", &uuid)
        .await
        .expect("read")
        .expect("captured at stage 11");
    assert_eq!(before.content, Some(json!({ "text": "Alice\nTel. 1" })));
    drop(store);

    let store = Store::open(&path, StoreOptions::default()).expect("migrated");
    store.set_sync_capture(Arc::clone(&recorder) as Arc<dyn SyncCapture>);
    store.flush_sync_capture().await.expect("flush");
    let id = SignatureId::parse(&uuid).expect("uuid");
    let migrated = store
        .signature(id.clone())
        .await
        .expect("read")
        .expect("signature");
    assert_eq!(migrated.name, "alice@example.org");
    assert_eq!(migrated.text, "Alice\nTel. 1");
    assert_eq!(migrated.html, None, "text only, HTML derived by the engine");
    let identity = store.identities(account).await.expect("identities")[0].id;
    let defaults = store.signature_defaults(identity).await.expect("defaults");
    assert_eq!(
        (defaults.new, defaults.reply),
        (Some(id.clone()), Some(id.clone()))
    );
    let identities = store.compose_identities(account).await.expect("compose");
    assert_eq!(identities[0].1.as_deref(), Some("Alice\nTel. 1"));
    let old_column: Option<String> = store
        .read(|conn| Ok(conn.query_row("SELECT signature FROM identity", [], |r| r.get(0))?))
        .await
        .expect("column");
    assert_eq!(old_column, None);

    // The record keeps its id and gets the new shape; the identity names its defaults.
    let after = store
        .sync_record("signature", &uuid)
        .await
        .expect("read")
        .expect("record");
    assert_eq!(
        after.content,
        Some(json!({ "name": "alice@example.org", "text": "Alice\nTel. 1" }))
    );
    assert!(after.version > before.version);
    let identity_record = store
        .sync_record("identity", &uuid)
        .await
        .expect("read")
        .expect("identity record");
    let content = identity_record.content.expect("content");
    assert_eq!(content["signatureNew"], json!(uuid));
    assert_eq!(content["signatureReply"], json!(uuid));
}

#[tokio::test]
async fn signatures_defaults_and_the_signature_of_a_draft() {
    let f = fixture().await;
    let store = &f.store;
    let identity = store.identities(f.account).await.expect("identities")[0].id;
    let (work, short) = (sig(1), sig(2));
    let saved = store
        .put_signature(row(
            &work,
            "Work",
            "<p>Alice <img src=\"cid:sig-00000000000000000000000000000001@signature\"></p>",
            vec![image(1)],
        ))
        .await
        .expect("work");
    assert_eq!(saved.images, vec![image(1)]);
    store
        .put_signature(row(&short, "Short", "<p>A.</p>", Vec::new()))
        .await
        .expect("short");
    // Changing keeps the place in the order.
    store
        .put_signature(row(&work, "Work 2", "<p>Alice</p>", Vec::new()))
        .await
        .expect("change");
    let all = store.signatures().await.expect("list");
    assert_eq!(
        all.iter().map(|s| s.name.as_str()).collect::<Vec<_>>(),
        ["Work 2", "Short"]
    );
    assert!(all[0].images.is_empty());

    // No defaults yet: a draft gets none unless it chose one.
    assert_eq!(
        store
            .signature_for(None, Some(identity), DraftKind::New)
            .await
            .expect("none"),
        None
    );
    store
        .set_signature_defaults(identity, Some(work.clone()), Some(short.clone()))
        .await
        .expect("defaults");
    let resolved = |chosen: Option<SignatureId>, kind| async move {
        store
            .signature_for(chosen, Some(identity), kind)
            .await
            .expect("resolve")
            .map(|s| s.name)
    };
    assert_eq!(
        resolved(None, DraftKind::New).await.as_deref(),
        Some("Work 2")
    );
    assert_eq!(
        resolved(None, DraftKind::Reply).await.as_deref(),
        Some("Short")
    );
    assert_eq!(
        resolved(None, DraftKind::Forward).await.as_deref(),
        Some("Short")
    );
    assert_eq!(
        resolved(Some(work.clone()), DraftKind::Reply)
            .await
            .as_deref(),
        Some("Work 2"),
        "the composer's choice"
    );
    assert_eq!(
        resolved(Some(sig(99)), DraftKind::Reply).await.as_deref(),
        Some("Short"),
        "a choice that is gone falls back to the default"
    );
    // A default must exist.
    assert!(matches!(
        store
            .set_signature_defaults(identity, Some(sig(99)), None)
            .await,
        Err(crate::StoreError::NotFound(_))
    ));

    // Deleting a signature: the defaults that name it mean "none" (the identity row and its
    // sync record stay as they are).
    assert!(store.delete_signature(short.clone()).await.expect("delete"));
    assert!(!store.delete_signature(short).await.expect("again"));
    let defaults = store.signature_defaults(identity).await.expect("defaults");
    assert_eq!((defaults.new, defaults.reply), (Some(work), None));
    assert_eq!(resolved(None, DraftKind::Reply).await, None);
}

#[tokio::test]
async fn the_text_signature_command_keeps_working_on_the_pool() {
    let f = fixture().await;
    let store = &f.store;
    let identity = store.identities(f.account).await.expect("identities")[0].id;
    store
        .set_identity_signature(identity, Some("Regards".into()))
        .await
        .expect("set");
    let defaults = store.signature_defaults(identity).await.expect("defaults");
    let id = defaults.new.clone().expect("default");
    assert_eq!(defaults.reply, Some(id.clone()));
    assert_eq!(
        store
            .signature(id.clone())
            .await
            .expect("read")
            .expect("row")
            .text,
        "Regards"
    );
    store
        .set_identity_signature(identity, None)
        .await
        .expect("remove");
    assert_eq!(store.signature(id).await.expect("read"), None);
    let defaults = store.signature_defaults(identity).await.expect("defaults");
    assert_eq!((defaults.new, defaults.reply), (None, None));
}

#[tokio::test]
async fn templates_are_stored_captured_and_applied() {
    let dir = tempfile::TempDir::new().expect("dir");
    let store = Store::open(&db_path(&dir), StoreOptions::default()).expect("open");
    store.set_sync_capture(Arc::new(Recorder::default()) as Arc<dyn SyncCapture>);
    let id = TemplateId::from_random(7);
    store
        .put_template(TemplateRow {
            id: id.clone(),
            name: "Thanks".into(),
            subject: "Thanks, {{first_name}}".into(),
            html: "<p>Hi {{first_name}}</p>".into(),
            to: Vec::new(),
            cc: Vec::new(),
            bcc: Vec::new(),
        })
        .await
        .expect("template");
    let record = store
        .sync_record("template", id.as_str())
        .await
        .expect("read")
        .expect("captured");
    assert_eq!(
        record.content,
        Some(
            json!({ "name": "Thanks", "subject": "Thanks, {{first_name}}",
                     "html": "<p>Hi {{first_name}}</p>" })
        )
    );
    assert!(store.delete_template(id.clone()).await.expect("delete"));
    let record = store
        .sync_record("template", id.as_str())
        .await
        .expect("read")
        .expect("tombstone");
    assert!(record.content.is_none() && record.deleted_version.is_some());

    // From another device: a template and a signature with an image land in their tables.
    let other = TemplateId::from_random(8);
    let signature = sig(9);
    let put = |kind: &str, id: &str, value: Value| SyncApply {
        kind: kind.into(),
        id: id.into(),
        expected: None,
        row: Some(SyncRecordRow {
            kind: kind.into(),
            id: id.into(),
            version: "1764000000000-00000000-x".into(),
            synced_version: Some("1764000000000-00000000-x".into()),
            content: Some(value.clone()),
            deleted_version: None,
        }),
        table: TableWrite::Put(value),
        rekey_from: None,
    };
    let outcome = store
        .apply_sync(
            vec![
                put(
                    "template",
                    other.as_str(),
                    json!({ "name": "B", "subject": "S", "html": "<p>B</p>" }),
                ),
                put(
                    "signature",
                    signature.as_str(),
                    json!({ "name": "Logo", "text": "L", "html": "<p>L</p>",
                            "images": [image(1).to_json()] }),
                ),
            ],
            None,
        )
        .await
        .expect("apply");
    assert_eq!(outcome.applied.len(), 2, "{outcome:?}");
    assert!(outcome.kinds.contains("template") && outcome.kinds.contains("signature"));
    assert_eq!(store.templates().await.expect("list")[0].name, "B");
    let applied = store
        .signature(signature.clone())
        .await
        .expect("read")
        .expect("signature");
    assert_eq!(applied.images, vec![image(1)]);
    // Applying is not a local change: the record keeps the pass's version.
    assert_eq!(
        store
            .sync_record("signature", signature.as_str())
            .await
            .expect("read")
            .expect("row")
            .version,
        "1764000000000-00000000-x"
    );
}

/// Stage 28 (decision 0096): a signature's kind is stored, captured (`kind` only for an HTML
/// signature, so an editor signature's record keeps its shape) and applied; a signature stored
/// before migration 0035 is an editor signature.
#[tokio::test]
async fn the_kind_of_a_signature_is_stored_captured_and_applied() {
    let dir = tempfile::TempDir::new().expect("dir");
    let path = db_path(&dir);
    let before = Schema::from_vec(MIGRATIONS[..MIGRATIONS.len() - 1].to_vec());
    let store = Store::open_with(&path, StoreOptions::default(), &before).expect("before 0035");
    let old = sig(20);
    store
        .write({
            let old = old.as_str().to_owned();
            move |tx| {
                tx.execute(
                    "INSERT INTO signature (uuid, name, html, text, images, position, created_at,
                                            updated_at)
                     VALUES (?1, 'Old', '<p>Old</p>', 'Old', '[]', 0, 0, 0)",
                    [&old],
                )?;
                Ok(())
            }
        })
        .await
        .expect("old signature");
    drop(store);

    let store = Store::open(&path, StoreOptions::default()).expect("migrated");
    store.set_sync_capture(Arc::new(Recorder::default()) as Arc<dyn SyncCapture>);
    let migrated = store
        .signature(old.clone())
        .await
        .expect("read")
        .expect("old");
    assert_eq!(migrated.kind, SignatureKind::Editor);

    let html = sig(21);
    let mut new = row(
        &html,
        "Card",
        "<table>\n  <tbody></tbody>\n</table>\n",
        vec![image(1)],
    );
    new.kind = SignatureKind::Html;
    let stored = store
        .put_signature(new.clone())
        .await
        .expect("html signature");
    assert_eq!(stored.kind, SignatureKind::Html);
    let record = store
        .sync_record("signature", html.as_str())
        .await
        .expect("read")
        .expect("captured");
    assert_eq!(
        record.content.as_ref().and_then(|c| c.get("kind")),
        Some(&json!("html"))
    );
    let editor = sig(22);
    store
        .put_signature(row(&editor, "Plain", "<p>Plain</p>", Vec::new()))
        .await
        .expect("editor signature");
    let record = store
        .sync_record("signature", editor.as_str())
        .await
        .expect("read")
        .expect("captured");
    assert_eq!(
        record.content,
        Some(json!({ "name": "Plain", "text": "Plain", "html": "<p>Plain</p>" }))
    );
    // Back to the editor: the kind goes with the save.
    new.kind = SignatureKind::Editor;
    let stored = store.put_signature(new).await.expect("editor again");
    assert_eq!(stored.kind, SignatureKind::Editor);

    // From another device: `kind: "html"` and a record without `kind`.
    let put = |id: &SignatureId, value: Value| SyncApply {
        kind: "signature".into(),
        id: id.as_str().into(),
        expected: None,
        row: Some(SyncRecordRow {
            kind: "signature".into(),
            id: id.as_str().into(),
            version: "1764000000000-00000000-x".into(),
            synced_version: Some("1764000000000-00000000-x".into()),
            content: Some(value.clone()),
            deleted_version: None,
        }),
        table: TableWrite::Put(value),
        rekey_from: None,
    };
    let other_html = sig(23);
    store
        .apply_sync(
            vec![
                put(
                    &other_html,
                    json!({ "name": "H", "text": "H", "html": "<p>H</p>\n", "kind": "html" }),
                ),
                put(
                    &html,
                    json!({ "name": "Card", "text": "C", "html": "<p>C</p>" }),
                ),
            ],
            None,
        )
        .await
        .expect("apply");
    let applied = store
        .signature(other_html)
        .await
        .expect("read")
        .expect("applied");
    assert_eq!(applied.kind, SignatureKind::Html);
    let applied = store.signature(html).await.expect("read").expect("applied");
    assert_eq!(applied.kind, SignatureKind::Editor);
}

fn address(name: Option<&str>, email: &str) -> Address {
    Address {
        name: name.map(str::to_owned),
        email: email.into(),
    }
}

/// Stage 16: a template stored before migration 0013 prefills no recipients, and its sync
/// record keeps the stage 10 shape.
#[tokio::test]
async fn templates_of_stage_10_migrate_to_no_recipients() {
    let dir = tempfile::TempDir::new().expect("dir");
    let path = db_path(&dir);
    let stage10 = Schema::from_vec(MIGRATIONS[..12].to_vec());
    let store = Store::open_with(&path, StoreOptions::default(), &stage10).expect("stage 10");
    let id = TemplateId::from_random(21);
    let uuid = id.as_str().to_owned();
    store
        .write(move |tx| {
            tx.execute(
                "INSERT INTO template (uuid, name, subject, html, position, created_at, updated_at)
                 VALUES (?1, 'Old', 'S', '<p>Old</p>', 0, 1, 1)",
                [&uuid],
            )?;
            Ok(())
        })
        .await
        .expect("stage 10 template");
    drop(store);

    let store = Store::open(&path, StoreOptions::default()).expect("migrated");
    store.set_sync_capture(Arc::new(Recorder::default()) as Arc<dyn SyncCapture>);
    let migrated = store
        .template(id.clone())
        .await
        .expect("read")
        .expect("template");
    assert_eq!(migrated.name, "Old");
    assert!(migrated.to.is_empty() && migrated.cc.is_empty() && migrated.bcc.is_empty());
    // A change of the old template is captured without recipient fields.
    store
        .put_template(TemplateRow {
            id: id.clone(),
            name: "Old".into(),
            subject: "S2".into(),
            html: "<p>Old</p>".into(),
            to: Vec::new(),
            cc: Vec::new(),
            bcc: Vec::new(),
        })
        .await
        .expect("change");
    let record = store
        .sync_record("template", id.as_str())
        .await
        .expect("read")
        .expect("captured");
    assert_eq!(
        record.content,
        Some(json!({ "name": "Old", "subject": "S2", "html": "<p>Old</p>" }))
    );
}

/// Stage 16: recipients are stored, captured (empty fields left out) and applied from another
/// device; a malformed field is refused.
#[tokio::test]
async fn template_recipients_are_stored_captured_and_applied() {
    let dir = tempfile::TempDir::new().expect("dir");
    let store = Store::open(&db_path(&dir), StoreOptions::default()).expect("open");
    store.set_sync_capture(Arc::new(Recorder::default()) as Arc<dyn SyncCapture>);
    let id = TemplateId::from_random(31);
    let stored = store
        .put_template(TemplateRow {
            id: id.clone(),
            name: "Report".into(),
            subject: "Weekly report".into(),
            html: "<p>Hi</p>".into(),
            to: vec![address(Some("Team"), "team@example.org")],
            cc: Vec::new(),
            bcc: vec![address(None, "archive@example.org")],
        })
        .await
        .expect("template");
    assert_eq!(stored.to, vec![address(Some("Team"), "team@example.org")]);
    assert_eq!(stored.bcc, vec![address(None, "archive@example.org")]);
    assert_eq!(
        store.template(id.clone()).await.expect("read"),
        Some(stored.clone())
    );
    let record = store
        .sync_record("template", id.as_str())
        .await
        .expect("read")
        .expect("captured");
    assert_eq!(
        record.content,
        Some(json!({
            "name": "Report", "subject": "Weekly report", "html": "<p>Hi</p>",
            "to": [{ "name": "Team", "email": "team@example.org" }],
            "bcc": [{ "name": null, "email": "archive@example.org" }],
        }))
    );

    let other = TemplateId::from_random(32);
    let bad = TemplateId::from_random(33);
    let put = |id: &str, value: Value| SyncApply {
        kind: "template".into(),
        id: id.into(),
        expected: None,
        row: Some(SyncRecordRow {
            kind: "template".into(),
            id: id.into(),
            version: "1764000000000-00000000-x".into(),
            synced_version: Some("1764000000000-00000000-x".into()),
            content: Some(value.clone()),
            deleted_version: None,
        }),
        table: TableWrite::Put(value),
        rekey_from: None,
    };
    let outcome = store
        .apply_sync(
            vec![
                put(
                    other.as_str(),
                    json!({ "name": "B", "subject": "S", "html": "<p>B</p>",
                            "cc": [{ "name": "Carol", "email": "carol@example.org" }] }),
                ),
                put(
                    bad.as_str(),
                    json!({ "name": "C", "subject": "S", "html": "<p>C</p>", "to": "x" }),
                ),
            ],
            None,
        )
        .await
        .expect("apply");
    let applied = store.template(other).await.expect("read").expect("applied");
    assert!(applied.to.is_empty() && applied.bcc.is_empty());
    assert_eq!(
        applied.cc,
        vec![address(Some("Carol"), "carol@example.org")]
    );
    assert!(
        store.template(bad).await.expect("read").is_none(),
        "{outcome:?}"
    );
}
