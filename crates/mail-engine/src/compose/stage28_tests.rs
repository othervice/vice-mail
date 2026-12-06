//! Stage 28 (decision 0096) through `AppCore`: HTML signatures saved with their pictures (own,
//! `data:`, from the network only when asked, counted by a local server), refused when too
//! large, previewed without network, shown for the composer, read from a file, synced as their
//! kind, and put into the message a draft sends.

use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Duration;

use mail_model::{
    AccountSettings, Address, Draft, DraftUpdate, ErrorCode, HtmlSignatureInput, MailScheme,
    NewDraft, Secret, Security, ServerSettings, SignatureId, SignatureImageProblem, SignatureInput,
    SignatureKind,
};
use tempfile::TempDir;

use super::snippets::with_signature;
use crate::credentials::{Credentials, MemorySecretStore};
use crate::reading::tests::counting_image_server;
use crate::sync::SyncConfig;
use crate::sync::fake::{FakeConnector, FakeServer, PASSWORD};
use crate::{AppCore, BuildInfo, CoreConfig, CoreServices};

/// A 1×1 PNG.
const PNG: &[u8] = &[
    0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x48, 0x44, 0x52,
    0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4,
    0x89, 0x00, 0x00, 0x00, 0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0xda, 0x63, 0xfc, 0xcf, 0xc0, 0x50,
    0x0f, 0x00, 0x04, 0x85, 0x01, 0x80, 0x84, 0xa9, 0x8c, 0x21, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45,
    0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
];

fn data_url(bytes: &[u8]) -> String {
    format!(
        "data:image/png;base64,{}",
        super::snippets::base64_encode(bytes)
    )
}

/// A PNG signature `n` bytes long (only the start is a picture; saving keeps `data:` pictures
/// as they are, so their size is what counts).
fn png_of(n: usize, seed: u8) -> Vec<u8> {
    let mut bytes = PNG.to_vec();
    bytes.resize(n.max(PNG.len()), seed);
    bytes
}

async fn core(dir: &TempDir) -> (AppCore<FakeConnector>, mail_model::AccountId) {
    let server = FakeServer::new();
    let mut services = CoreServices::with_connector(
        Credentials::new(Arc::new(MemorySecretStore::new())),
        FakeConnector(Arc::clone(&server)),
    );
    services.sync = SyncConfig {
        poll_interval: Duration::from_secs(600),
        settings_sync_auto: false,
        ..SyncConfig::default()
    };
    // The local counter server of the tests is on loopback.
    services.reading.remote.allow_loopback = true;
    let core = AppCore::start(
        CoreConfig {
            data_dir: dir.path().join("data"),
            build: BuildInfo {
                version: "0".into(),
                commit: None,
                build_date: None,
            },
        },
        services,
    )
    .await;
    let server = |host: &str, port| ServerSettings {
        host: host.into(),
        port,
        security: Security::Tls,
        username: "alice".into(),
    };
    let account = core
        .add_account(
            AccountSettings {
                credential: Default::default(),
                protocol: Default::default(),
                email: "alice@fake.test".into(),
                display_name: "Alice".into(),
                imap: server("imap.fake.test", 993),
                smtp: server("smtp.fake.test", 465),
            },
            Secret::new(PASSWORD.into()),
        )
        .await
        .expect("account")
        .id;
    (core, account)
}

fn input(id: Option<SignatureId>, source: &str, embed: bool) -> HtmlSignatureInput {
    HtmlSignatureInput {
        id,
        name: "Card".into(),
        source: source.into(),
        embed_remote_images: embed,
    }
}

/// A generator-shaped signature with a logo at `logo` (names invented).
fn card(logo: &str) -> String {
    format!(
        "<table cellpadding=\"0\" cellspacing=\"0\" class=\"sig\" style=\"font-family:Arial;\
         color:#1f3864\"><tr><td style=\"border-right:2px solid #0a66c2\"><img src=\"{logo}\" \
         width=\"64\" alt=\"Example Ltd\" onerror=\"x()\"></td><td><strong>Alex Example</strong>\
         <br><a href=\"tel:+41440000000\">+41 44 000 00 00</a> | \
         <a href=\"mailto:alex@example.com\">alex@example.com</a></td></tr></table>\
         <script>alert(1)</script>"
    )
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn data_pictures_become_own_ones_and_network_pictures_need_consent() {
    let dir = TempDir::new().expect("dir");
    let (core, _) = core(&dir).await;
    let (port, connections) = counting_image_server().await;
    let remote = format!("http://127.0.0.1:{port}/logo.png");

    // Declined: nothing is loaded, the picture is gone and named.
    let source = format!(
        "{}<p><img src=\"{}\" alt=\"badge\"><img src=\"cid:other@signature\">\
         <img src=\"file:///etc/x.png\"></p>",
        card(&remote),
        data_url(PNG)
    );
    let saved = core
        .save_html_signature(input(None, &source, false))
        .await
        .expect("saved");
    assert_eq!(connections.load(Ordering::SeqCst), 0, "nothing fetched");
    let signature = &saved.signature;
    assert_eq!(signature.kind, SignatureKind::Html);
    assert!(
        signature.html.starts_with("<table cellpadding=\"0\""),
        "{}",
        signature.html
    );
    assert!(
        signature.html.contains("tel:+41440000000"),
        "{}",
        signature.html
    );
    assert!(!signature.html.contains("127.0.0.1"), "{}", signature.html);
    assert!(!signature.html.contains("script") && !signature.html.contains("class="));
    assert_eq!(signature.images.len(), 1, "the data: picture");
    let cid = &signature.images[0].content_id;
    assert!(
        signature.html.contains(&format!("src=\"cid:{cid}\"")),
        "{}",
        signature.html
    );
    assert_eq!(
        signature.text,
        "Alex Example\n+41 44 000 00 00 | alex@example.com"
    );
    let report = &saved.report;
    assert!(report.has_colors);
    assert_eq!(report.removed_elements, ["script"]);
    assert!(report.removed_attributes.contains(&"class".to_owned()));
    let problems: Vec<(u32, &SignatureImageProblem)> = report
        .images
        .iter()
        .map(|n| (n.index, &n.problem))
        .collect();
    assert_eq!(
        problems,
        [
            (1, &SignatureImageProblem::Declined),
            (3, &SignatureImageProblem::NotOwn),
            (4, &SignatureImageProblem::Unsupported),
        ]
    );
    assert_eq!(report.images[0].source, remote);

    // Saved again with consent: fetched once (twice shown), encoded again, embedded; the own
    // picture stays, an unreachable and a private address are named.
    let source = format!(
        "{}<p><img src=\"{remote}\"><img src=\"cid:{cid}\">\
         <img src=\"http://10.0.0.1/x.png\"></p>",
        card(&remote)
    );
    let saved = core
        .save_html_signature(input(Some(signature.id.clone()), &source, true))
        .await
        .expect("embedded");
    assert_eq!(
        connections.load(Ordering::SeqCst),
        1,
        "one fetch for one address"
    );
    let signature = &saved.signature;
    assert_eq!(signature.images.len(), 2, "{:?}", signature.images);
    assert!(!signature.html.contains("http://"), "{}", signature.html);
    assert!(signature.images.iter().any(|i| i.content_id == *cid));
    let fetched = signature
        .images
        .iter()
        .find(|i| i.content_id != *cid)
        .expect("fetched");
    assert_eq!(fetched.file_name, "logo.png");
    assert_eq!(fetched.mime, "image/png");
    assert_eq!(
        signature
            .html
            .matches(&format!("cid:{}", fetched.content_id))
            .count(),
        2,
        "{}",
        signature.html
    );
    assert_eq!(
        saved
            .report
            .images
            .iter()
            .map(|n| (n.index, n.problem.clone()))
            .collect::<Vec<_>>(),
        [(4, SignatureImageProblem::Unreachable)]
    );

    // Back to the editor: the kind goes with the save.
    let editor = core
        .save_signature(SignatureInput {
            id: Some(signature.id.clone()),
            name: "Card".into(),
            html: "<p>Alex</p>".into(),
        })
        .await
        .expect("editor");
    assert_eq!(editor.signature.kind, SignatureKind::Editor);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn pictures_over_the_limits_and_large_sources_are_refused() {
    let dir = TempDir::new().expect("dir");
    let (core, _) = core(&dir).await;
    let large = png_of(97 * 1024, 1);
    let err = core
        .save_html_signature(input(
            None,
            &format!("<img src=\"{}\">", data_url(&large)),
            false,
        ))
        .await
        .expect_err("too large");
    assert_eq!(err.code(), ErrorCode::SignatureImageRefused);
    assert!(
        err.detail()
            .is_some_and(|d| d.contains("99328") && d.contains("98304")),
        "{err:?}"
    );
    // Together more than 128 KiB.
    let two = format!(
        "<img src=\"{}\"><img src=\"{}\">",
        data_url(&png_of(70 * 1024, 2)),
        data_url(&png_of(70 * 1024, 3))
    );
    let err = core
        .save_html_signature(input(None, &two, false))
        .await
        .expect_err("together too large");
    assert_eq!(err.code(), ErrorCode::SignatureImageRefused);
    // More than eight.
    let many: String = (0..9u8)
        .map(|n| format!("<img src=\"{}\">", data_url(&png_of(200, n))))
        .collect();
    let err = core
        .save_html_signature(input(None, &many, false))
        .await
        .expect_err("too many");
    assert_eq!(err.code(), ErrorCode::SignatureImageRefused);
    // The same picture twice is one picture.
    let twice = format!(
        "<img src=\"{0}\"><img src=\"{0}\">",
        data_url(&png_of(200, 9))
    );
    let saved = core
        .save_html_signature(input(None, &twice, false))
        .await
        .expect("twice");
    assert_eq!(saved.signature.images.len(), 1);
    // The source and the cleaned HTML.
    let err = core
        .save_html_signature(input(None, &"x".repeat(3 << 20), false))
        .await
        .expect_err("source too large");
    assert_eq!(err.code(), ErrorCode::SignatureTooLarge);
    let err = core
        .save_html_signature(input(
            None,
            &format!("<p>{}</p>", "word ".repeat(12_000)),
            false,
        ))
        .await
        .expect_err("cleaned too large");
    assert_eq!(err.code(), ErrorCode::SignatureTooLarge);
    assert!(
        core.list_signatures().await.expect("list").len() == 1,
        "nothing else saved"
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_preview_loads_nothing_and_names_the_hosts() {
    let dir = TempDir::new().expect("dir");
    let (core, _) = core(&dir).await;
    let (port, connections) = counting_image_server().await;
    let source = format!(
        "{}<p><img src=\"{}\"><img src=\"https://cdn.example.net/x.png\"></p>",
        card(&format!("http://127.0.0.1:{port}/logo.png")),
        data_url(PNG)
    );
    for scheme in [MailScheme::Light, MailScheme::Dark] {
        let preview = core
            .preview_html_signature(None, source.clone(), scheme)
            .await
            .expect("preview");
        assert_eq!(connections.load(Ordering::SeqCst), 0, "nothing fetched");
        assert_eq!(preview.remote_hosts, ["127.0.0.1", "cdn.example.net"]);
        assert_eq!(preview.remote_images.len(), 2);
        assert!(preview.srcdoc.contains("<table"), "{}", preview.srcdoc);
        assert!(
            preview.srcdoc.contains("data:image/"),
            "the data: picture, encoded again"
        );
        assert!(!preview.srcdoc.contains("<script"), "{}", preview.srcdoc);
        assert!(preview.report.has_colors);
        assert!(
            preview.report.images.is_empty(),
            "{:?}",
            preview.report.images
        );
    }
    assert!(
        core.list_signatures().await.expect("list").is_empty(),
        "nothing saved"
    );
    // A picture over the limit is named in the preview instead of refusing it.
    let preview = core
        .preview_html_signature(
            None,
            format!("<img src=\"{}\">", data_url(&png_of(97 * 1024, 1))),
            MailScheme::Light,
        )
        .await
        .expect("preview");
    assert!(matches!(
        preview.report.images[0].problem,
        SignatureImageProblem::TooLarge { limit: 98_304, .. }
    ));
}

fn update(draft: &Draft, signature: SignatureId, format: mail_model::ComposeFormat) -> DraftUpdate {
    DraftUpdate {
        identity_id: draft.identity_id,
        to: draft.to.clone(),
        cc: Vec::new(),
        bcc: Vec::new(),
        subject: "Hello".into(),
        format,
        body_html: "<p>Hi Bob <span style=\"color:red\">now</span></p>".into(),
        body_text: "Hi Bob now".into(),
        include_quote: true,
        quote_position: mail_model::QuotePosition::Above,
        include_signature: true,
        signature_id: Some(signature),
    }
}

/// The message the draft sends now, quoted-printable undone as far as the checks need it.
async fn built(core: &AppCore<FakeConnector>, draft: &Draft) -> String {
    let store = core.store_for_tests();
    let stored = store
        .draft(draft.id.clone())
        .await
        .expect("read")
        .expect("draft");
    let identities = store.compose_identities(stored.account).await.expect("ids");
    let sender = super::build::sender_of(&stored, &identities).expect("sender");
    let sender = with_signature(store, &stored, sender)
        .await
        .expect("signature");
    let root = super::files::compose_dir(store);
    let files = super::build::files_of(&root, &stored).expect("files");
    let message = super::build::outgoing(&stored, &sender, files, 1_764_000_000);
    let built = mail_content::build_message(&message).expect("build");
    String::from_utf8_lossy(&built.for_sending)
        .replace("=\r\n", "")
        .replace("=3D", "=")
        .replace("=20", " ")
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_draft_sends_the_html_signature_as_it_is_with_its_pictures() {
    let dir = TempDir::new().expect("dir");
    let (core, account) = core(&dir).await;
    let saved = core
        .save_html_signature(input(None, &card(&data_url(PNG)), false))
        .await
        .expect("saved")
        .signature;
    let cid = saved.images[0].content_id.clone();
    let draft = core
        .create_draft(NewDraft::New {
            account_id: account,
            identity_id: None,
            to: vec![Address {
                name: Some("Bob".into()),
                email: "bob@example.org".into(),
            }],
        })
        .await
        .expect("draft");
    let draft = core
        .save_draft(
            draft.id.clone(),
            update(&draft, saved.id.clone(), mail_model::ComposeFormat::Html),
        )
        .await
        .expect("save");
    let text = built(&core, &draft).await;
    assert!(text.contains("multipart/related"), "{text}");
    assert!(text.contains(&format!("Content-ID: <{cid}>")), "{text}");
    assert!(
        text.contains("<table cellpadding=\"0\" cellspacing=\"0\""),
        "{text}"
    );
    assert!(text.contains("color:#1f3864;"), "{text}");
    assert!(
        text.contains("<meta name=\"color-scheme\" content=\"light\">"),
        "{text}"
    );
    assert!(
        !text.contains("color:red"),
        "the own text stays colourless: {text}"
    );
    assert!(
        text.contains("-- \r\nAlex Example\r\n+41 44 000 00 00 | alex@example.com"),
        "{text}"
    );

    // The text format: only the signature's text.
    let draft = core
        .save_draft(
            draft.id.clone(),
            update(&draft, saved.id.clone(), mail_model::ComposeFormat::Text),
        )
        .await
        .expect("text");
    let text = built(&core, &draft).await;
    assert!(
        !text.contains("text/html") && !text.contains("multipart/related"),
        "{text}"
    );
    assert!(text.contains("-- \r\nAlex Example"), "{text}");

    // The composer shows it as it is sent, both kinds.
    let rendered = core
        .render_signature(saved.id.clone(), MailScheme::Light)
        .await
        .expect("render");
    assert!(rendered.srcdoc.contains("<table"), "{}", rendered.srcdoc);
    assert!(
        rendered.srcdoc.contains("data:image/"),
        "{}",
        rendered.srcdoc
    );
    let editor = core
        .save_signature(SignatureInput {
            id: None,
            name: "Plain".into(),
            html: "<p>Alex</p>".into(),
        })
        .await
        .expect("editor")
        .signature;
    let rendered = core
        .render_signature(editor.id, MailScheme::Dark)
        .await
        .expect("render editor");
    assert!(rendered.srcdoc.contains("Alex"), "{}", rendered.srcdoc);
}

#[tokio::test]
async fn an_html_file_is_read_as_text_within_its_limit() {
    let dir = TempDir::new().expect("dir");
    let (core, _) = core(&dir).await;
    let path = dir.path().join("sig.html");
    std::fs::write(&path, b"\xEF\xBB\xBF<p>Gr\xC3\xBC\xC3\x9Fe</p>").expect("write");
    assert_eq!(
        core.read_signature_html_file(path.clone())
            .await
            .expect("utf-8"),
        "<p>Grüße</p>"
    );
    std::fs::write(&path, b"<p>Gr\xFC\xDFe</p>").expect("write");
    assert_eq!(
        core.read_signature_html_file(path.clone())
            .await
            .expect("latin-1"),
        "<p>Grüße</p>"
    );
    std::fs::write(&path, b"\x89PNG\r\n\x1a\n\0\0\0").expect("write");
    let err = core
        .read_signature_html_file(path.clone())
        .await
        .expect_err("binary");
    assert_eq!(err.code(), ErrorCode::SignatureFileUnreadable);
    std::fs::write(&path, vec![b'x'; (2 << 20) + 1]).expect("write");
    let err = core
        .read_signature_html_file(path.clone())
        .await
        .expect_err("large");
    assert_eq!(err.code(), ErrorCode::SignatureTooLarge);
    let err = core
        .read_signature_html_file(dir.path().to_owned())
        .await
        .expect_err("folder");
    assert_eq!(err.code(), ErrorCode::SignatureFileUnreadable);
    let err = core
        .read_signature_html_file(dir.path().join("missing.html"))
        .await
        .expect_err("missing");
    assert_eq!(err.code(), ErrorCode::SignatureFileUnreadable);
}

#[tokio::test]
async fn a_dropped_html_file_is_read_once_and_used_up() {
    let dir = TempDir::new().expect("dir");
    let (core, _) = core(&dir).await;
    let bytes = "<table><tr><td>Grüße</td></tr></table>".as_bytes();
    let size = u64::try_from(bytes.len()).expect("size");
    let id = core
        .begin_file_upload("sig.html".into(), size)
        .await
        .expect("begin");
    core.append_file_upload(id.clone(), 0, bytes.to_vec())
        .await
        .expect("append");
    assert_eq!(
        core.read_uploaded_signature_html(id.clone())
            .await
            .expect("text"),
        "<table><tr><td>Grüße</td></tr></table>"
    );
    // Used up: a second read does not find it.
    assert!(core.read_uploaded_signature_html(id).await.is_err());

    let png = core
        .begin_file_upload("logo.png".into(), 12)
        .await
        .expect("begin");
    core.append_file_upload(png.clone(), 0, b"\x89PNG\r\n\x1a\n\0\0\0\0".to_vec())
        .await
        .expect("append");
    let err = core
        .read_uploaded_signature_html(png)
        .await
        .expect_err("binary");
    assert_eq!(err.code(), ErrorCode::SignatureFileUnreadable);
}
