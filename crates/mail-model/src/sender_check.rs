//! Stage 24 (decision 0092): whether the sender of a message is probably who it claims to be.
//!
//! Computed by the core without any network from the message's header fields, the user's own
//! addresses and the local contacts (`mail_content::check_sender`); shown by the reading pane as
//! a calm warning with one line per reason.

use serde::{Deserialize, Serialize};
use specta_typescript::Number;

/// Most trusted senders.
pub const MAX_TRUSTED_SENDERS: usize = 10_000;

/// The sender check of one message (part of [`crate::MessageView`]).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SenderCheck {
    /// The checked address (the message's first `From`), normalised (lower case, IDNA domain):
    /// what "Trust this sender" stores.
    pub address: String,
    /// The user trusts this address: the reading pane shows no warning for it.
    pub trusted: bool,
    /// Why the sender may not be who it claims to be, strongest first; empty for an ordinary
    /// message. Computed also while `trusted`.
    pub reasons: Vec<SenderReason>,
}

impl SenderCheck {
    /// Whether the reading pane warns.
    pub fn warns(&self) -> bool {
        !self.trusted && !self.reasons.is_empty()
    }
}

/// One concrete reason to doubt the sender. Domains are shown in Unicode; `ascii` carries the
/// punycode form where it differs.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum SenderReason {
    /// The message claims the user's own address, and the user's mail server could not confirm
    /// it (DMARC failed).
    OwnAddressUnconfirmed { address: String },
    /// The user's mail server's DMARC check failed for a domain that asks receivers to reject or
    /// quarantine such mail.
    AuthFailed { domain: String },
    /// The display name carries another address (`"service@paypal.com" <x@evil.example>`).
    NameHasAddress {
        /// The address in the name.
        named: String,
        /// The domain the message really comes from.
        domain: String,
    },
    /// The display name names a well-known brand, the address belongs to another domain.
    NameClaimsBrand { brand: String, domain: String },
    /// The display name is that of a contact the user writes to, at another address.
    NameOfContact {
        name: String,
        /// One address the user writes to that contact at.
        known: String,
    },
    /// The domain imitates a brand's, the user's own or a correspondent's domain.
    Lookalike {
        domain: String,
        ascii: Option<String>,
        /// The domain it imitates.
        imitates: String,
        how: LookalikeKind,
    },
    /// A known domain written in front of a foreign one (`paypal.com.example.net`).
    DomainInSubdomain {
        domain: String,
        /// The known domain (or brand) in front.
        named: String,
        /// The registrable domain the address really belongs to.
        actual: String,
    },
    /// The domain mixes letters of different alphabets or imitates Latin letters, without
    /// resembling a domain the app knows.
    ForeignLetters { domain: String, ascii: String },
    /// Weaker evidence: the user's mail server could not confirm the domain (DMARC failed, but
    /// the domain does not ask for rejection). Shown with another reason, or alone for the
    /// user's own domains and addresses the user writes to.
    AuthUnconfirmed { domain: String },
}

/// How a domain imitates another.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub enum LookalikeKind {
    /// Letters swapped for similar ones (`paypa1`, `rn` for `m`, `vv` for `w`, a hyphen).
    Letters,
    /// Written with characters of another alphabet or with accents (international domain).
    Script,
    /// The known name with a word added (`paypal-secure.com`).
    AddedWord,
}

/// A sender the user trusts: no authenticity warning for this exact address (synced).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TrustedSender {
    /// Normalised address (lower case, IDNA domain).
    pub address: String,
    /// Unix milliseconds.
    #[specta(type = Number)]
    pub created_at: i64,
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn wire_format() {
        let check = SenderCheck {
            address: "service@paypa1.com".into(),
            trusted: false,
            reasons: vec![
                SenderReason::NameClaimsBrand {
                    brand: "PayPal".into(),
                    domain: "paypa1.com".into(),
                },
                SenderReason::Lookalike {
                    domain: "paypa1.com".into(),
                    ascii: None,
                    imitates: "paypal.com".into(),
                    how: LookalikeKind::Letters,
                },
            ],
        };
        assert!(check.warns());
        assert_eq!(
            serde_json::to_value(&check).expect("json"),
            json!({
                "address": "service@paypa1.com",
                "trusted": false,
                "reasons": [
                    { "kind": "nameClaimsBrand", "brand": "PayPal", "domain": "paypa1.com" },
                    { "kind": "lookalike", "domain": "paypa1.com", "ascii": null,
                      "imitates": "paypal.com", "how": "letters" }
                ]
            })
        );
        let trusted = SenderCheck {
            trusted: true,
            ..check
        };
        assert!(!trusted.warns());
    }
}
