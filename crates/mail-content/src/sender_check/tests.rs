//! The sender check on realistic messages: true positives, and a corpus of ordinary mail that
//! must stay quiet (provider formats of `Authentication-Results`, newsletters sent through
//! mail services, mailing lists, forwarding, brands' own mail, the user's own mail, names with
//! umlauts, legitimate international domains).
//!
//! The `Authentication-Results` fields follow the formats the providers document or show in
//! "show original": Gmail (`mx.google.com`, policy and disposition in a comment, `arc=`),
//! Microsoft 365 (no authserv-id, `action=`, `compauth=`), iCloud (one field per method under
//! `*.icloud.com`), Fastmail (`policy.published-domain-policy`), rspamd as used by many hosts
//! such as mailbox.org (`(policy=reject)`), OpenDMARC (`(p=reject dis=none)`). GMX and WEB.DE
//! deliver without such a field.

use mail_model::{LookalikeKind, SenderCheck, SenderReason};

use super::*;
use crate::parse;

const ME: &str = "max.mustermann@gmx.de";
const ME_WORK: &str = "max@mustermann-it.de";

fn context() -> SenderContext {
    SenderContext {
        own_addresses: vec![ME.into(), ME_WORK.into()],
        correspondents: vec![
            Correspondent {
                address: "anna.schmidt@firma-schmidt.de".into(),
                group: 1,
                names: vec!["Anna Schmidt".into()],
            },
            Correspondent {
                address: "klaus@mustermann-it.de".into(),
                group: 2,
                names: vec!["Klaus Mustermann".into()],
            },
            Correspondent {
                address: "jutta.weber@web.de".into(),
                group: 3,
                names: vec!["Jutta Weber".into()],
            },
            // Merged by the user: two addresses, one person.
            Correspondent {
                address: "peter@lehmann-bau.de".into(),
                group: 4,
                names: vec!["Peter Lehmann".into()],
            },
            Correspondent {
                address: "peter.lehmann@gmail.com".into(),
                group: 4,
                names: vec!["Peter Lehmann".into()],
            },
        ],
        sender_group: None,
        trusted: false,
    }
}

/// Checks a raw message (headers only are enough) with the default context.
fn run(raw: &str) -> SenderCheck {
    check_with(raw, &context())
}

fn check_with(raw: &str, context: &SenderContext) -> SenderCheck {
    let raw = raw.replace('\n', "\r\n");
    let parsed = parse(raw.as_bytes());
    let from = parsed.headers.from.first().expect("a From").clone();
    let facts = SenderFacts {
        from: &from,
        trace: &parsed.trace,
        mailing_list: parsed.headers.list.id.is_some() || !parsed.headers.list.post.is_empty(),
    };
    check_sender(&facts, context).expect("a check")
}

fn kinds(check: &SenderCheck) -> Vec<&'static str> {
    check
        .reasons
        .iter()
        .map(|r| match r {
            SenderReason::OwnAddressUnconfirmed { .. } => "ownAddressUnconfirmed",
            SenderReason::AuthFailed { .. } => "authFailed",
            SenderReason::NameHasAddress { .. } => "nameHasAddress",
            SenderReason::NameClaimsBrand { .. } => "nameClaimsBrand",
            SenderReason::NameOfContact { .. } => "nameOfContact",
            SenderReason::Lookalike { .. } => "lookalike",
            SenderReason::DomainInSubdomain { .. } => "domainInSubdomain",
            SenderReason::ForeignLetters { .. } => "foreignLetters",
            SenderReason::AuthUnconfirmed { .. } => "authUnconfirmed",
        })
        .collect()
}

const GMAIL_PASS: &str = "Delivered-To: max.mustermann@gmail.com
Received: by 2002:a05:6a10:cc8a:b0:5a9:1b2:3c4d with SMTP id x10csp123456pxb;
        Thu, 27 Nov 2026 08:12:01 -0800 (PST)
X-Received: by 2002:a17:906:1b2:b0:a9a:1234:5678 with SMTP id x18mr123456ejz.1.1764259921000;
        Thu, 27 Nov 2026 08:12:01 -0800 (PST)
ARC-Seal: i=1; a=rsa-sha256; t=1764259921; cv=none; d=google.com; s=arc-20240605; b=abc
ARC-Authentication-Results: i=1; mx.google.com;
       dkim=pass header.i=@{d} header.s=s1 header.b=AbCd;
       spf=pass (google.com: domain of bounce@{d} designates 192.0.2.10 as permitted sender) smtp.mailfrom=bounce@{d};
       dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from={d}
Return-Path: <bounce@{d}>
Received: from o1.mail.{d} (o1.mail.{d}. [192.0.2.10])
        by mx.google.com with ESMTPS id a1si123456ejb.12.2026.11.27.08.12.00
        for <max.mustermann@gmail.com>
        (version=TLS1_3 cipher=TLS_AES_256_GCM_SHA384 bits=256/256);
        Thu, 27 Nov 2026 08:12:00 -0800 (PST)
Received-SPF: pass (google.com: domain of bounce@{d} designates 192.0.2.10 as permitted sender) client-ip=192.0.2.10;
Authentication-Results: mx.google.com;
       dkim=pass header.i=@{d} header.s=s1 header.b=AbCd;
       spf=pass (google.com: domain of bounce@{d} designates 192.0.2.10 as permitted sender) smtp.mailfrom=bounce@{d};
       dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from={d}
DKIM-Signature: v=1; a=rsa-sha256; c=relaxed/relaxed; d={d}; s=s1; h=from:subject; bh=x; b=y
";

/// A Gmail delivery that passed for domain `d`, then the message's own header.
fn gmail_pass(domain: &str, own_header: &str) -> String {
    format!("{}{own_header}", GMAIL_PASS.replace("{d}", domain))
}

/// A Gmail delivery with the given DMARC result (with its comment) for domain `d`.
fn gmail_dmarc(domain: &str, dmarc: &str, own_header: &str) -> String {
    format!(
        "Delivered-To: max.mustermann@gmail.com
Received: by 2002:a05:6a10:cc8a:b0:5a9:1b2:3c4d with SMTP id x10csp123456pxb;
        Thu, 27 Nov 2026 08:12:01 -0800 (PST)
Return-Path: <bounce@relay.example>
Received: from relay.example (relay.example. [198.51.100.7])
        by mx.google.com with ESMTPS id a1si123456ejb.12.2026.11.27.08.12.00;
        Thu, 27 Nov 2026 08:12:00 -0800 (PST)
Authentication-Results: mx.google.com;
       spf=softfail (google.com: domain of transitioning bounce@relay.example does not designate 198.51.100.7 as permitted sender) smtp.mailfrom=bounce@relay.example;
       {dmarc} header.from={domain}
{own_header}"
    )
}

const BODY: &str = "Subject: Hallo
Date: Thu, 27 Nov 2026 17:12:00 +0100
Message-ID: <abc@example.org>
To: max.mustermann@gmail.com
MIME-Version: 1.0
Content-Type: text/plain; charset=utf-8

Text.
";

// ---------------------------------------------------------------------------------------------
// True positives

#[test]
fn a_brand_name_from_a_free_mail_address() {
    let check = run(&gmail_pass(
        "gmail.com",
        &format!("From: \"PayPal\" <paypal.service.de@gmail.com>\n{BODY}"),
    ));
    assert_eq!(
        check.reasons,
        [SenderReason::NameClaimsBrand {
            brand: "PayPal".into(),
            domain: "gmail.com".into()
        }]
    );
    assert_eq!(check.address, "paypal.service.de@gmail.com");
    assert!(check.warns());
}

#[test]
fn another_address_in_the_name() {
    let check = run(&format!(
        "From: \"service@paypal.com\" <x7@evil.example>\n{BODY}"
    ));
    assert_eq!(
        check.reasons,
        [SenderReason::NameHasAddress {
            named: "service@paypal.com".into(),
            domain: "evil.example".into()
        }]
    );
}

#[test]
fn a_brand_name_with_a_look_alike_domain() {
    let check = run(&format!("From: PayPal <service@paypa1.com>\n{BODY}"));
    assert_eq!(
        check.reasons,
        [
            SenderReason::NameClaimsBrand {
                brand: "PayPal".into(),
                domain: "paypa1.com".into()
            },
            SenderReason::Lookalike {
                domain: "paypa1.com".into(),
                ascii: None,
                imitates: "paypal.com".into(),
                how: LookalikeKind::Letters
            }
        ]
    );
    for (from, imitates) in [
        ("no-reply@rnicrosoft.com", "microsoft.com"),
        ("info@arnazon.de", "amazon.com"),
        ("support@vvhatsapp.com", "whatsapp.com"),
        ("konto@netfl1x.com", "netflix.com"),
        ("service@pay-pal.de", "paypal.com"),
        ("rechnung@musterrnann-it.de", "mustermann-it.de"),
        ("anna.schmidt@firma-schrnidt.de", "firma-schmidt.de"),
    ] {
        let check = run(&format!("From: Service <{from}>\n{BODY}"));
        assert!(
            check.reasons.iter().any(|r| matches!(r,
                SenderReason::Lookalike { imitates: i, how: LookalikeKind::Letters, .. } if i == imitates)),
            "{from}: {:?}",
            check.reasons
        );
    }
}

#[test]
fn international_look_alikes() {
    // "аррӏе" in Cyrillic, written as punycode in the header.
    let check = run(&format!("From: Apple <id@xn--80ak6aa92e.com>\n{BODY}"));
    assert_eq!(
        check.reasons,
        [
            SenderReason::NameClaimsBrand {
                brand: "Apple".into(),
                domain: "аррӏе.com".into()
            },
            SenderReason::Lookalike {
                domain: "аррӏе.com".into(),
                ascii: Some("xn--80ak6aa92e.com".into()),
                imitates: "apple.com".into(),
                how: LookalikeKind::Script
            }
        ]
    );
    // Mixed scripts ("pаypal" with a Cyrillic а) and an accent.
    for from in ["service@p\u{0430}ypal.com", "service@päypal.com"] {
        let check = run(&format!("From: Service <{from}>\n{BODY}"));
        assert!(
            matches!(check.reasons.as_slice(), [SenderReason::Lookalike { how: LookalikeKind::Script, imitates, .. }] if imitates == "paypal.com"),
            "{from}: {:?}",
            check.reasons
        );
    }
    // Other alphabets that imitate nothing known.
    let shop = run(&format!(
        "From: Angebote <info@sh\u{043e}p-angebote.com>\n{BODY}"
    ));
    assert!(
        matches!(shop.reasons.as_slice(), [SenderReason::ForeignLetters { domain, ascii }]
            if domain == "sh\u{043e}p-angebote.com" && ascii.starts_with("xn--")),
        "{:?}",
        shop.reasons
    );
}

#[test]
fn a_word_added_to_a_brand_and_brands_in_front_of_foreign_domains() {
    let added = run(&format!(
        "From: Kundenservice <noreply@paypal-secure.com>\n{BODY}"
    ));
    assert_eq!(
        added.reasons,
        [SenderReason::Lookalike {
            domain: "paypal-secure.com".into(),
            ascii: None,
            imitates: "paypal.com".into(),
            how: LookalikeKind::AddedWord
        }]
    );
    let check_dhl = run(&format!(
        "From: Sendung <info@secure-dhl-tracking.info>\n{BODY}"
    ));
    assert_eq!(kinds(&check_dhl), ["lookalike"]);

    let front = run(&format!(
        "From: Service <noreply@paypal.com.login-check.net>\n{BODY}"
    ));
    assert_eq!(
        front.reasons,
        [SenderReason::DomainInSubdomain {
            domain: "paypal.com.login-check.net".into(),
            named: "paypal.com".into(),
            actual: "login-check.net".into()
        }]
    );
    let label = run(&format!(
        "From: Service <noreply@amazon.konto-pruefung.de>\n{BODY}"
    ));
    assert_eq!(kinds(&label), ["domainInSubdomain"]);
    // The user's own domain in front of a foreign one.
    let own = run(&format!(
        "From: Buchhaltung <rechnung@mustermann-it.de.invoice-portal.example>\n{BODY}"
    ));
    assert!(
        matches!(own.reasons.as_slice(), [SenderReason::DomainInSubdomain { named, .. }] if named == "mustermann-it.de"),
        "{:?}",
        own.reasons
    );
}

#[test]
fn spaced_disguised_and_glued_brand_names() {
    for name in [
        "P a y P a l",
        "PayPaI Kundenservice",
        "Pay\u{200B}Pal",
        "Amaz0n.de",
        "Microsoft Account Team",
        "Sparkasse Kundenservice",
        "ING",
        "Meta Business Support",
        "Booking.com",
        "Deutsche Post",
        "GMX Sicherheitsteam",
    ] {
        let check = run(&format!(
            "From: \"{name}\" <x@random-domain.example>\n{BODY}"
        ));
        assert_eq!(
            kinds(&check),
            ["nameClaimsBrand"],
            "{name}: {:?}",
            check.reasons
        );
    }
    // A brand's label with a suffix it does not use.
    let xyz = run(&format!("From: PayPal <service@paypal.xyz>\n{BODY}"));
    assert_eq!(kinds(&xyz), ["nameClaimsBrand"]);
}

#[test]
fn a_contacts_name_at_another_address() {
    // Chief executive fraud: the boss's name from a free mail address.
    let check = run(&format!(
        "From: Klaus Mustermann <klaus.mustermann.office@gmail.com>\n{BODY}"
    ));
    assert_eq!(
        check.reasons,
        [SenderReason::NameOfContact {
            name: "Klaus Mustermann".into(),
            known: "klaus@mustermann-it.de".into()
        }]
    );
    let reversed = run(&format!(
        "From: \"Schmidt, Anna\" <a.schmidt1987@outlook.de>\n{BODY}"
    ));
    assert_eq!(kinds(&reversed), ["nameOfContact"]);
}

#[test]
fn the_receiving_server_failed_dmarc() {
    // Spoofed brand mail Gmail put into spam.
    let spam = run(&gmail_dmarc(
        "paypal.com",
        "dmarc=fail (p=REJECT sp=REJECT dis=QUARANTINE)",
        &format!("From: PayPal <service@paypal.com>\n{BODY}"),
    ));
    assert_eq!(
        spam.reasons,
        [SenderReason::AuthFailed {
            domain: "paypal.com".into()
        }]
    );
    // Microsoft 365, p=reject applied as quarantine.
    let m365 = run(&format!(
        "Received: from AM0PR02MB1234.eurprd02.prod.outlook.com (2603:10a6:208::1) by
 AM0PR02MB5678.eurprd02.prod.outlook.com with HTTPS; Thu, 27 Nov 2026 16:12:02 +0000
Authentication-Results: spf=fail (sender IP is 198.51.100.7)
 smtp.mailfrom=bank.example; dkim=none (message not signed)
 header.d=none;dmarc=fail action=oreject header.from=bank.example;compauth=fail
 reason=000
Received-SPF: Fail (protection.outlook.com: domain of bank.example does not
 designate 198.51.100.7 as permitted sender) receiver=protection.outlook.com;
 client-ip=198.51.100.7; helo=relay.example;
Received: from relay.example (198.51.100.7) by
 AM0PR02MB5678.mail.protection.outlook.com (10.167.242.1) with Microsoft SMTP
 Server id 15.20.8000.1 via Frontend Transport; Thu, 27 Nov 2026 16:12:01 +0000
From: Bank Example <service@bank.example>
{BODY}"
    ));
    assert_eq!(kinds(&m365), ["authFailed"]);
    // Fastmail, p=quarantine.
    let fastmail = run(&format!(
        "Return-Path: <bounce@relay.example>
Received: from mx3.messagingengine.com (mx3.messagingengine.com [10.0.0.3])
\t by sloti1.internal (Cyrus) with LMTPA; Thu, 27 Nov 2026 11:12:03 -0500
Authentication-Results: mx3.messagingengine.com;
    dkim=none (no signatures found);
    dmarc=fail policy.published-domain-policy=quarantine
      policy.applied-disposition=quarantine
      policy.evaluated-disposition=quarantine
      (p=quarantine,d=quarantine,d.eval=quarantine) policy.policy-from=p
      header.from=bank.example;
    iprev=pass smtp.remote-ip=198.51.100.7 (relay.example);
    spf=fail smtp.mailfrom=bounce@relay.example smtp.helo=relay.example
From: \"Bank Example\" <service@bank.example>
{BODY}"
    ));
    assert_eq!(kinds(&fastmail), ["authFailed"]);
}

#[test]
fn mail_claiming_the_users_own_address() {
    // Extortion mail "from yourself" (rspamd, as at mailbox.org; the domain has p=none).
    let raw = format!(
        "Return-Path: <x@relay.example>
Received: from mx1.mailbox.org ([10.1.1.1]) by mbox.mailbox.org; Thu, 27 Nov 2026 17:12:03 +0100
Authentication-Results: mx1.mailbox.org;
\tdkim=none;
\tdmarc=fail reason=\"No valid SPF, No valid DKIM\" header.from=gmx.de (policy=none);
\tspf=softfail (mx1.mailbox.org: domain of x@relay.example is not allowed to send mail) smtp.mailfrom=x@relay.example
From: {ME}
{BODY}"
    );
    let check = run(&raw);
    assert_eq!(
        check.reasons,
        [SenderReason::OwnAddressUnconfirmed { address: ME.into() }]
    );
}

#[test]
fn weaker_evidence_stands_alone_only_for_known_senders() {
    // The exact address of a correspondent, failing at a domain with p=none.
    let known = run(&gmail_dmarc(
        "firma-schmidt.de",
        "dmarc=fail (p=NONE sp=NONE dis=NONE)",
        &format!("From: Anna Schmidt <anna.schmidt@firma-schmidt.de>\n{BODY}"),
    ));
    assert_eq!(
        known.reasons,
        [SenderReason::AuthUnconfirmed {
            domain: "firma-schmidt.de".into()
        }]
    );
    // With another reason it supports it.
    let with_brand = run(&gmail_dmarc(
        "random-shop.example",
        "dmarc=fail (p=NONE sp=NONE dis=NONE)",
        &format!("From: Amazon <info@random-shop.example>\n{BODY}"),
    ));
    assert_eq!(kinds(&with_brand), ["nameClaimsBrand", "authUnconfirmed"]);
}

#[test]
fn trusted_senders_keep_their_reasons_but_do_not_warn() {
    let mut context = context();
    context.trusted = true;
    let check = check_with(
        &format!("From: PayPal <service@paypa1.com>\n{BODY}"),
        &context,
    );
    assert!(check.trusted);
    assert_eq!(check.reasons.len(), 2);
    assert!(!check.warns());
}

// ---------------------------------------------------------------------------------------------
// Ordinary mail that must stay quiet

fn assert_quiet(raw: &str, what: &str) {
    let check = run(raw);
    assert!(check.reasons.is_empty(), "{what}: {:?}", check.reasons);
}

#[test]
fn brands_own_mail_is_quiet() {
    for (domain, from) in [
        ("mail.paypal.de", "\"PayPal\" <paypal@mail.paypal.de>"),
        ("amazon.de", "\"Amazon.de\" <versandbestaetigung@amazon.de>"),
        ("mailer.netflix.com", "Netflix <info@mailer.netflix.com>"),
        (
            "email.teams.microsoft.com",
            "Microsoft Teams <noreply@email.teams.microsoft.com>",
        ),
        (
            "accountprotection.microsoft.com",
            "Microsoft account team <account-security-noreply@accountprotection.microsoft.com>",
        ),
        (
            "docs.google.com",
            "\"Anna Schmidt (Google Docs)\" <comments-noreply@docs.google.com>",
        ),
        (
            "docusign.net",
            "\"Anna Schmidt via DocuSign\" <dse_na2@docusign.net>",
        ),
        (
            "dropbox.com",
            "\"Anna Schmidt via Dropbox\" <no-reply@dropbox.com>",
        ),
        (
            "sparkasse-koelnbonn.de",
            "Sparkasse <service@sparkasse-koelnbonn.de>",
        ),
        (
            "vr-bank-mittelhessen.de",
            "\"VR Bank\" <info@vr-bank-mittelhessen.de>",
        ),
        ("dhl.de", "DHL Paket <noreply@dhl.de>"),
        ("gmx.net", "GMX <mailings@gmx.net>"),
        ("web.de", "WEB.DE <neu@web.de>"),
        (
            "facebookmail.com",
            "Facebook <notification@facebookmail.com>",
        ),
        (
            "linkedin.com",
            "\"Anna Schmidt via LinkedIn\" <messages-noreply@linkedin.com>",
        ),
        ("booking.com", "Booking.com <noreply@booking.com>"),
        ("swisscom.ch", "Swisscom <noreply@swisscom.ch>"),
        ("postfinance.ch", "PostFinance <info@postfinance.ch>"),
        ("ing.de", "ING <info@ing.de>"),
        ("email.apple.com", "Apple <no_reply@email.apple.com>"),
        ("amazon.co.uk", "Amazon <order-update@amazon.co.uk>"),
    ] {
        assert_quiet(&gmail_pass(domain, &format!("From: {from}\n{BODY}")), from);
    }
}

#[test]
fn newsletters_through_mail_services_are_quiet() {
    // Sent through SendGrid and Mailchimp with the brand's own From domain: the envelope is
    // the service's, DKIM signs for the brand.
    let sendgrid = "Delivered-To: max.mustermann@gmail.com
Received: by 2002:a05:6a10:cc8a:b0:5a9:1b2:3c4d with SMTP id x10csp1;
        Thu, 27 Nov 2026 08:12:01 -0800 (PST)
Return-Path: <bounces+123-abcd-max.mustermann=gmail.com@em1234.zalando.de>
Received: from o1.ptr1234.zalando.de (o1.ptr1234.zalando.de. [167.89.0.1])
        by mx.google.com with ESMTPS id a1si1;
        Thu, 27 Nov 2026 08:12:00 -0800 (PST)
Authentication-Results: mx.google.com;
       dkim=pass header.i=@zalando.de header.s=s1 header.b=AbCd;
       dkim=pass header.i=@sendgrid.info header.s=smtpapi header.b=EfGh;
       spf=pass (google.com: domain of bounces+123-abcd-max.mustermann=gmail.com@em1234.zalando.de designates 167.89.0.1 as permitted sender) smtp.mailfrom=\"bounces+123-abcd-max.mustermann=gmail.com@em1234.zalando.de\";
       dmarc=pass (p=REJECT sp=REJECT dis=NONE) header.from=zalando.de
From: Zalando <info@service-mail.zalando.de>
";
    assert_quiet(&format!("{sendgrid}{BODY}"), "SendGrid");
    let mailchimp = "Received: from mail180-1.suw11.mcdlv.net (mail180-1.suw11.mcdlv.net [198.2.180.1])
        by mx.google.com with ESMTPS id b2si2;
        Thu, 27 Nov 2026 08:12:00 -0800 (PST)
Authentication-Results: mx.google.com;
       dkim=pass header.i=@mail180-1.suw11.mcdlv.net header.s=k1 header.b=X;
       spf=pass smtp.mailfrom=\"bounce-mc.us1_123.456-max.mustermann=gmail.com@mail180-1.suw11.mcdlv.net\";
       dmarc=fail (p=NONE sp=NONE dis=NONE) header.from=sv-musterstadt.de
From: SV Musterstadt <info@sv-musterstadt.de>
";
    // A small club whose newsletter is not aligned (p=none): no warning.
    assert_quiet(&format!("{mailchimp}{BODY}"), "Mailchimp");
}

#[test]
fn mailing_lists_and_forwarding_are_quiet() {
    // A list that breaks DKIM (subject tag, footer), the poster's domain without enforcement.
    let list = gmail_dmarc(
        "example.org",
        "dmarc=fail (p=NONE sp=NONE dis=NONE)",
        &format!(
            "From: Hans Dampf <hans@example.org>\nList-Id: Users <users.lists.example.net>\nList-Post: <mailto:users@lists.example.net>\n{BODY}"
        ),
    );
    assert_quiet(&list, "list, p=none");
    // A list that rewrites From for p=reject domains (DMARC mitigation).
    let rewritten = gmail_pass(
        "lists.example.net",
        &format!(
            "From: \"'hans@strict.example' via Users\" <users@lists.example.net>\nList-Id: <users.lists.example.net>\n{BODY}"
        ),
    );
    assert_quiet(&rewritten, "list, From rewritten");
    // The user's own post coming back through a list.
    let own_post = gmail_dmarc(
        "mustermann-it.de",
        "dmarc=fail (p=NONE sp=NONE dis=NONE)",
        &format!("From: Max Mustermann <{ME_WORK}>\nList-Id: <users.lists.example.net>\n{BODY}"),
    );
    assert_quiet(&own_post, "own post through a list");
    // Forwarded by Microsoft 365 with ARC; Gmail trusted the seal.
    let forwarded = gmail_dmarc(
        "strict.example",
        "arc=pass (i=1 spf=pass spfdomain=strict.example dkim=pass dkdomain=strict.example dmarc=pass fromdomain=strict.example);\n       dmarc=fail (p=REJECT sp=REJECT dis=NONE)",
        &format!("From: Hans <hans@strict.example>\n{BODY}"),
    );
    assert_quiet(&forwarded, "forwarded with ARC");
    // Forwarded without changes: SPF fails, DKIM still passes, so DMARC passes.
    let plain_forward = gmail_dmarc(
        "strict.example",
        "dkim=pass header.i=@strict.example;\n       dmarc=pass (p=REJECT sp=REJECT dis=NONE)",
        &format!("From: Hans <hans@strict.example>\n{BODY}"),
    );
    assert_quiet(&plain_forward, "forwarded, DKIM intact");
    // Microsoft let an ARC result override the failure.
    let m365 = format!(
        "Authentication-Results: spf=fail (sender IP is 198.51.100.7) smtp.mailfrom=strict.example; dkim=fail (body hash did not verify) header.d=strict.example;dmarc=fail action=quarantine header.from=strict.example;compauth=pass reason=130
From: Hans <hans@strict.example>
{BODY}"
    );
    assert_quiet(&m365, "M365 ARC override");
}

#[test]
fn provider_formats_that_pass_are_quiet() {
    let icloud = format!(
        "Return-Path: <bounce@news.example>
Original-Recipient: rfc822;max@icloud.com
Received: from ma-mx-1.icloud.com by p00-icloudmta-asmtp-us-west-2a-10-percent-0 (Postfix) with ESMTPS;
 Thu, 27 Nov 2026 16:12:03 +0000 (UTC)
Authentication-Results: dmarc.icloud.com; dmarc=pass header.from=news.example
Authentication-Results: dmarc.icloud.com; bimi=skipped reason=insufficient dmarc
Authentication-Results: dkim-verifier.icloud.com; dkim=pass (2048-bit key) header.d=news.example header.i=@news.example header.b=AbCd
Authentication-Results: spf.icloud.com; spf=pass (spf.icloud.com: domain of bounce@news.example designates 192.0.2.1 as permitted sender) smtp.mailfrom=bounce@news.example
Received-SPF: pass (spf.icloud.com: domain of bounce@news.example designates 192.0.2.1 as permitted sender) receiver=spf.icloud.com; client-ip=192.0.2.1
From: News <news@news.example>
{BODY}"
    );
    assert_quiet(&icloud, "iCloud");
    let m365 = format!(
        "Authentication-Results: spf=pass (sender IP is 192.0.2.1) smtp.mailfrom=news.example; dkim=pass (signature was verified) header.d=news.example;dmarc=pass action=none header.from=news.example;compauth=pass reason=100
From: News <news@news.example>
{BODY}"
    );
    assert_quiet(&m365, "Microsoft 365");
    // GMX and WEB.DE add no Authentication-Results.
    let gmx = format!(
        "Return-Path: <jutta.weber@web.de>
Received: from mout.web.de ([212.227.15.3]) by mx-ha.gmx.net (mxgmx114 [212.227.17.5]) with ESMTPS;
 Thu, 27 Nov 2026 17:12:03 +0100
From: Jutta Weber <jutta.weber@web.de>
{BODY}"
    );
    assert_quiet(&gmx, "GMX without Authentication-Results");
    // No DMARC record at all.
    let none = gmail_dmarc(
        "small-firm.example",
        "dmarc=none",
        &format!("From: Kanzlei <info@small-firm.example>\n{BODY}"),
    );
    assert_quiet(&none, "no DMARC record");
}

#[test]
fn a_senders_own_authentication_results_are_ignored() {
    // A message carrying a "failed" verdict in its own header (below From) and a "pass" one
    // of a server that is not the receiving one.
    let raw = format!(
        "Received: from relay.example by mx.example.net; Thu, 27 Nov 2026 17:12:03 +0100
From: Hans <hans@strict.example>
Authentication-Results: mx.example.net; dmarc=fail (p=reject) header.from=strict.example
{BODY}"
    );
    assert_quiet(&raw, "forged verdict below From");
}

#[test]
fn the_users_own_and_known_mail_is_quiet() {
    // Sent to oneself, passed.
    assert_quiet(
        &gmail_pass("gmx.de", &format!("From: Max Mustermann <{ME}>\n{BODY}")),
        "own address",
    );
    // A colleague at the user's own domain; another suffix of a known domain.
    assert_quiet(
        &format!("From: Erika Muster <erika@mustermann-it.de>\n{BODY}"),
        "colleague",
    );
    assert_quiet(
        &format!("From: Jutta Weber <jutta.weber@web.de>\n{BODY}"),
        "correspondent",
    );
    assert_quiet(
        &format!("From: Newsletter <news@gmx.net>\n{BODY}"),
        "gmx.net next to the own gmx.de",
    );
    // A contact's name from the same organisation, and from an address merged into the contact.
    assert_quiet(
        &format!("From: Anna Schmidt <a.schmidt@firma-schmidt.de>\n{BODY}"),
        "same organisation",
    );
    let mut merged = context();
    merged.sender_group = Some(4);
    let check = check_with(
        &format!("From: Peter Lehmann <p.lehmann@posteo.de>\n{BODY}"),
        &merged,
    );
    assert!(check.reasons.is_empty(), "{:?}", check.reasons);
    // Namesakes of people the user never wrote to.
    assert_quiet(
        &format!("From: Thomas Müller <thomas.mueller@t-online.de>\n{BODY}"),
        "namesake",
    );
    // A one-word name that matches a contact's first name.
    assert_quiet(
        &format!("From: Anna <anna@other.example>\n{BODY}"),
        "first name only",
    );
    // A role many senders share, also when the user wrote to one of them.
    let mut support = context();
    support.correspondents.push(Correspondent {
        address: "support@shop-a.example".into(),
        group: 9,
        names: vec!["Customer Service".into()],
    });
    let check = check_with(
        &format!("From: Customer Service <noreply@shop-b.example>\n{BODY}"),
        &support,
    );
    assert!(check.reasons.is_empty(), "{:?}", check.reasons);
}

#[test]
fn ordinary_names_and_domains_are_quiet() {
    for from in [
        "Jürgen Müller <juergen.mueller@example.org>",
        "\"Dipl.-Ing. Hans Meier\" <meier@ingenieurbuero-meier.de>",
        "\"Hotel Adler Booking\" <reservierung@hotel-adler.example>",
        "\"Booking Department\" <res@grandhotel.example>",
        "\"Meta Schmidt\" <meta.schmidt@gmx.de>",
        "\"Contoso – Microsoft Gold Partner\" <info@contoso.example>",
        "\"Telekom Shop Musterstadt\" <shop@tk-musterstadt.example>",
        "\"Big Apple Pizza\" <order@bigapple.example>",
        "\"Sparkassen-Immobilien Musterstadt\" <info@s-immo.example>",
        "\"Weekly Outlook\" <research@bank.example>",
        "Bäckerei Müller <info@bäckerei-müller.de>",
        "Müller Bau <info@xn--mller-bau-q9a.de>",
        "日本の店 <info@日本語.jp>",
        "Яндекс <noreply@яндекс.рф>",
        "Webdesign Weber <hallo@web-design-weber.de>",
        "\"Max\" <max@mail.de>",
        "Ups Team <team@oops.example>",
        "Hermes Arzneimittel <info@hermes-arzneimittel.example>",
        "\"Upsala Reisen\" <info@upsala.example>",
    ] {
        assert_quiet(&format!("From: {from}\n{BODY}"), from);
    }
}

#[test]
fn messages_without_a_usable_address_are_not_checked() {
    let raw = format!("From: Undisclosed\n{BODY}").replace('\n', "\r\n");
    let parsed = parse(raw.as_bytes());
    let from = mail_model::Address {
        name: Some("Undisclosed".into()),
        email: String::new(),
    };
    let facts = SenderFacts {
        from: &from,
        trace: &parsed.trace,
        mailing_list: false,
    };
    assert_eq!(check_sender(&facts, &context()), None);
}

#[test]
fn the_parser_keeps_the_trace() {
    let raw = gmail_pass("example.org", &format!("From: x <x@example.org>\n{BODY}"))
        .replace('\n', "\r\n");
    let parsed = parse(raw.as_bytes());
    let names: Vec<&str> = parsed
        .trace
        .iter()
        .map(|f| f.name.as_str())
        .take(4)
        .collect();
    assert_eq!(
        names,
        ["delivered-to", "received", "x-received", "arc-seal"]
    );
    let results: Vec<&TraceField> = parsed
        .trace
        .iter()
        .filter(|f| f.name == "authentication-results")
        .collect();
    assert_eq!(results.len(), 1);
    assert!(results[0].value.contains("dmarc=pass"));
    assert!(
        parsed
            .trace
            .iter()
            .filter(|f| f.name != "authentication-results")
            .all(|f| f.value.is_empty())
    );
    // Thousands of fields: the trace keeps a bounded part.
    let many = format!(
        "{}From: x <x@example.org>\n\nx",
        "X-Junk: 1\n".repeat(5_000)
    )
    .replace('\n', "\r\n");
    assert_eq!(parse(many.as_bytes()).trace.len(), MAX_TRACE_FIELDS);
}

#[test]
fn checking_is_fast_with_many_correspondents() {
    let mut context = context();
    for i in 0..5_000 {
        context.correspondents.push(Correspondent {
            address: format!("person{i}@company{i}.example"),
            group: 100 + i,
            names: vec![format!("Person Nummer{i}")],
        });
    }
    let raw = gmail_pass(
        "gmail.com",
        &format!("From: \"Person Nummer42\" <x@gmail.com>\n{BODY}"),
    );
    let start = std::time::Instant::now();
    let check = check_with(&raw, &context);
    let took = start.elapsed();
    assert_eq!(kinds(&check), ["nameOfContact"]);
    eprintln!("sender check, 5,000 correspondents: {took:?}");
    // A debug build, also on slow CI runners (137 ms once on Windows); release builds are several
    // times faster. Generous, like `search::bench::small_data_meets_generous_thresholds`: only a
    // real regression (a scan per correspondent pair, quadratic work) fails it.
    assert!(took.as_millis() < 500, "took {took:?}");
}
