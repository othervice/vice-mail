//! Stage 24 (decision 0092): the sender check through `AppCore`: part of the message view,
//! not for the user's own mail, trusting and no longer trusting a sender.

use mail_model::{BodyFormat, ErrorCode, LookalikeKind, SenderReason};

use super::RemoteConfig;
use super::tests::Harness;
use crate::sync::fake::FakeServer;

/// A spoofed brand mail with the receiving server's failed DMARC check on top.
const SPOOFED: &str = "Return-Path: <bounce@relay.example>\r\n\
Received: from relay.example (relay.example [198.51.100.7]) by mx.fake.test; Thu, 27 Nov 2026 17:12:00 +0100\r\n\
Authentication-Results: mx.fake.test; spf=fail smtp.mailfrom=relay.example;\r\n\
\tdmarc=fail (p=reject dis=quarantine) header.from=paypa1.com\r\n\
From: \"PayPal\" <service@paypa1.com>\r\n\
To: alice@fake.test\r\n\
Subject: Ihr Konto wurde eingeschraenkt\r\n\
Message-ID: <spoof-1@relay.example>\r\n\
Content-Type: text/plain; charset=utf-8\r\n\r\n\
Bitte bestaetigen Sie Ihre Daten.\r\n";

const NORMAL: &str = "Received: from mail.example.org by mx.fake.test; Thu, 27 Nov 2026 17:12:00 +0100\r\n\
Authentication-Results: mx.fake.test; dkim=pass header.d=example.org; dmarc=pass header.from=example.org\r\n\
From: Anna Schmidt <anna@example.org>\r\n\
To: alice@fake.test\r\n\
Subject: Kaffee?\r\n\
Message-ID: <normal-1@example.org>\r\n\
Content-Type: text/plain; charset=utf-8\r\n\r\n\
Morgen um zehn?\r\n";

/// "From yourself", failing the server's check (extortion mail).
const FROM_ME: &str = "Received: from relay.example by mx.fake.test; Thu, 27 Nov 2026 17:12:00 +0100\r\n\
Authentication-Results: mx.fake.test; dmarc=fail (p=none dis=none) header.from=fake.test\r\n\
From: alice@fake.test\r\n\
To: alice@fake.test\r\n\
Subject: Ich habe Zugriff auf dein Konto\r\n\
Message-ID: <me-1@relay.example>\r\n\
Content-Type: text/plain; charset=utf-8\r\n\r\n\
Zahle.\r\n";

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn the_view_carries_the_check_and_trust_hides_it() {
    let server = FakeServer::new();
    server.deliver_raw("INBOX", SPOOFED.as_bytes());
    server.deliver_raw("INBOX", NORMAL.as_bytes());
    server.deliver_raw("INBOX", FROM_ME.as_bytes());
    let mut h = Harness::new(&server, RemoteConfig::default()).await;
    let account = h.add().await;
    let items = h.items(h.inbox(account).await).await;
    assert_eq!(items.len(), 3);

    let mut views = Vec::new();
    for item in &items {
        views.push(h.open_fetched(item.id, BodyFormat::Auto).await);
    }
    let find = |address: &str| {
        views
            .iter()
            .find(|v| {
                v.sender_check
                    .as_ref()
                    .is_some_and(|c| c.address == address)
            })
            .unwrap_or_else(|| panic!("no view from {address}"))
    };
    let spoofed = find("service@paypa1.com");
    let check = spoofed.sender_check.as_ref().expect("check");
    assert_eq!(
        check.reasons,
        [
            SenderReason::AuthFailed {
                domain: "paypa1.com".into()
            },
            SenderReason::NameClaimsBrand {
                brand: "PayPal".into(),
                domain: "paypa1.com".into()
            },
            SenderReason::Lookalike {
                domain: "paypa1.com".into(),
                ascii: None,
                imitates: "paypal.com".into(),
                how: LookalikeKind::Letters
            },
        ]
    );
    assert!(check.warns());
    let normal = find("anna@example.org");
    assert!(
        normal
            .sender_check
            .as_ref()
            .is_some_and(|c| c.reasons.is_empty())
    );
    let me = find("alice@fake.test");
    assert_eq!(
        me.sender_check.as_ref().expect("check").reasons,
        [SenderReason::OwnAddressUnconfirmed {
            address: "alice@fake.test".into()
        }]
    );

    // Trust: the same reasons, no warning; synced as a record of its own.
    let listed = h
        .core
        .trust_sender(" Service@PAYPA1.com ".into())
        .await
        .expect("trust");
    assert_eq!(listed.len(), 1);
    assert_eq!(listed[0].address, "service@paypa1.com");
    let again = h
        .core
        .get_message(spoofed.id, BodyFormat::Auto)
        .await
        .expect("view");
    let check = again.sender_check.expect("check");
    assert!(check.trusted && !check.warns());
    assert_eq!(check.reasons.len(), 3);

    assert!(
        h.core
            .untrust_sender("service@paypa1.com".into())
            .await
            .expect("untrust")
            .is_empty()
    );
    let back = h
        .core
        .get_message(spoofed.id, BodyFormat::Auto)
        .await
        .expect("view");
    assert!(back.sender_check.expect("check").warns());
    assert!(
        h.core
            .list_trusted_senders()
            .await
            .expect("list")
            .is_empty()
    );
    assert_eq!(
        h.core
            .trust_sender("not an address".into())
            .await
            .map_err(|e| e.code()),
        Err(ErrorCode::InvalidArgument)
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn own_mail_is_not_checked_and_a_missing_body_checks_the_name() {
    let server = FakeServer::new();
    server.deliver_raw("Sent", FROM_ME.as_bytes());
    server.deliver("INBOX", 1, false);
    let mut h = Harness::new(&server, RemoteConfig::default()).await;
    let account = h.add().await;
    let sent = h
        .core
        .list_mailboxes(account)
        .await
        .expect("mailboxes")
        .into_iter()
        .find(|m| m.path == "Sent")
        .expect("sent")
        .id;
    let message = h.items(sent).await[0].id;
    let view = h.open_fetched(message, BodyFormat::Auto).await;
    assert_eq!(view.sender_check, None);

    // Not stored yet: the list's sender is checked at once.
    let message = h.items(h.inbox(account).await).await[0].id;
    let first = h
        .core
        .get_message(message, BodyFormat::Auto)
        .await
        .expect("view");
    assert_eq!(first.body, mail_model::MessageBody::Loading);
    let check = first.sender_check.expect("checked from the list's data");
    assert_eq!(check.address, "sender@fake.test");
    assert!(check.reasons.is_empty());
}
