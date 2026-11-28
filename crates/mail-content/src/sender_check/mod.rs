//! Stage 24 (decision 0092): is the sender of a message probably who it claims to be?
//!
//! Pure rules over what the message says and what the device knows, without any network (no
//! DNS, no lookups):
//! - the **display name** carries another address, names a well-known brand while the address
//!   belongs to another domain ([`brands`]), or is the name of a contact the user writes to while
//!   the address is none of that contact's ([`names`]);
//! - the **domain** imitates a brand's, the user's own or a correspondent's domain: other
//!   alphabets or accents, swapped letters (`paypa1`, `rn` for `m`), a word added to a brand
//!   (`paypal-secure.com`), a known domain in front of a foreign one (`paypal.com.example.net`)
//!   ([`domain`]). The same registrable domain is never a look-alike, nor is a different
//!   suffix alone (`gmx.de` and `gmx.net`);
//! - the **user's own mail server** says DMARC failed (`Authentication-Results`, only the
//!   receiving server's fields, [`auth`]).
//!
//! False alarms cost more than misses: a warning that cries wolf teaches people to ignore it.
//! Every rule therefore errs on the quiet side, and every reason says concretely what is odd.

mod auth;
mod brands;
mod domain;
mod names;
#[cfg(test)]
mod tests;

use std::collections::{BTreeMap, HashSet};

use mail_model::{Address, LookalikeKind, SenderCheck, SenderReason};

use crate::contacts::unicode_domain;
use crate::links::{imitates_latin, mixes_scripts};
use crate::normalize_address;

pub use domain::registrable_domain;

use auth::Dmarc;
use brands::{BRANDS, Brand};
use domain::{DomainParts, label_skeleton, owned_by, owner, parts, same_skeleton};

/// Most header fields of a message kept for the check (the trace of a message is short; a
/// message with thousands of fields is not worth more).
pub const MAX_TRACE_FIELDS: usize = 300;
/// Longest `Authentication-Results` value kept.
pub const MAX_TRACE_VALUE_BYTES: usize = 8 * 1024;

/// One top-level header field as the check needs it: the name in lower case, and the raw value
/// for `Authentication-Results` (empty for every other field).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct TraceField {
    pub name: String,
    pub value: String,
}

/// The header fields of a message in order, as [`crate::parse`] keeps them.
pub fn trace_fields<'a>(fields: impl Iterator<Item = (&'a str, &'a [u8])>) -> Vec<TraceField> {
    fields
        .take(MAX_TRACE_FIELDS)
        .map(|(name, value)| {
            let name = name.trim().to_ascii_lowercase();
            let value = if name == "authentication-results" {
                let cut = value.get(..MAX_TRACE_VALUE_BYTES).unwrap_or(value);
                String::from_utf8_lossy(cut).into_owned()
            } else {
                String::new()
            };
            TraceField { name, value }
        })
        .collect()
}

/// What the message says about its sender.
#[derive(Debug, Clone, Copy)]
pub struct SenderFacts<'a> {
    /// The first `From`.
    pub from: &'a Address,
    /// The header fields (empty while only the list's data is stored).
    pub trace: &'a [TraceField],
    /// The message came through a mailing list (`List-Id`, `List-Post`).
    pub mailing_list: bool,
}

/// A contact the user writes to (has sent mail to): one row per address.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Correspondent {
    /// Normalised address.
    pub address: String,
    /// Addresses merged into one contact share the group.
    pub group: i64,
    /// The names the address is known by (the user's name for it first).
    pub names: Vec<String>,
}

/// What the device knows about the user and their correspondence.
#[derive(Debug, Clone, Default)]
pub struct SenderContext {
    /// The user's own addresses (accounts and identities), normalised.
    pub own_addresses: Vec<String>,
    /// Contacts the user has written to.
    pub correspondents: Vec<Correspondent>,
    /// The contact group of the sender's address, if it is in the directory.
    pub sender_group: Option<i64>,
    /// The user trusts the sender's address.
    pub trusted: bool,
}

/// Checks the sender. `None` when the message has no usable sender address.
pub fn check_sender(facts: &SenderFacts<'_>, context: &SenderContext) -> Option<SenderCheck> {
    let address = normalize_address(&facts.from.email)?;
    let sender = parts(&address.domain);
    let mut reasons = Vec::new();
    let own: HashSet<&str> = context.own_addresses.iter().map(String::as_str).collect();
    let is_own = own.contains(address.key.as_str());
    let writes_to_sender = context
        .correspondents
        .iter()
        .any(|c| c.address == address.key);
    let own_domains: HashSet<String> = context
        .own_addresses
        .iter()
        .filter_map(|a| a.rsplit_once('@'))
        .filter_map(|(_, domain)| registrable_domain(domain))
        .collect();

    // 1. What the user's mail server says.
    let mut soft_auth = None;
    if let Some(Dmarc::Fail { policy, overridden }) = auth::dmarc(facts.trace, &address.domain)
        && !overridden
    {
        let shown = sender
            .as_ref()
            .map_or_else(|| unicode_domain(&address.domain), DomainParts::shown);
        let brand_domain = sender.as_ref().and_then(owner).is_some();
        if is_own {
            if !(facts.mailing_list && !policy.enforced()) {
                reasons.push(SenderReason::OwnAddressUnconfirmed {
                    address: address.display(),
                });
            }
        } else if policy.enforced() || brand_domain {
            reasons.push(SenderReason::AuthFailed { domain: shown });
        } else if !facts.mailing_list {
            let own_domain = sender
                .as_ref()
                .is_some_and(|p| own_domains.contains(&p.registrable));
            soft_auth = Some((
                SenderReason::AuthUnconfirmed { domain: shown },
                writes_to_sender || own_domain,
            ));
        }
    }

    // 2. What the display name claims.
    let name = facts
        .from
        .name
        .as_deref()
        .map(str::trim)
        .unwrap_or_default();
    if !name.is_empty() && !is_own {
        name_reasons(
            name,
            &address.key,
            sender.as_ref(),
            facts,
            context,
            &own,
            writes_to_sender,
            &mut reasons,
        );
    }

    // 3. What the domain imitates.
    if let Some(sender) = &sender
        && !is_own
    {
        domain_reasons(sender, context, &own_domains, &mut reasons);
    }

    if let Some((reason, alone)) = soft_auth
        && (alone || !reasons.is_empty())
    {
        reasons.push(reason);
    }
    Some(SenderCheck {
        address: address.key,
        trusted: context.trusted,
        reasons,
    })
}

#[allow(clippy::too_many_arguments)]
fn name_reasons(
    name: &str,
    key: &str,
    sender: Option<&DomainParts>,
    facts: &SenderFacts<'_>,
    context: &SenderContext,
    own: &HashSet<&str>,
    writes_to_sender: bool,
    reasons: &mut Vec<SenderReason>,
) {
    let shown = sender.map_or_else(
        || {
            key.rsplit('@')
                .next()
                .map(unicode_domain)
                .unwrap_or_default()
        },
        DomainParts::shown,
    );
    // Another address in the name. Mailing lists write the poster's address into the name of
    // the list's own address (DMARC rewriting): there only a brand's or the user's own address
    // counts.
    let mut named_brand = None;
    if let Some(named) = names::address_in_name(name, key) {
        let named_domain = named.rsplit_once('@').and_then(|(_, d)| parts(d));
        let same_site = matches!(
            (named_domain.as_ref(), sender),
            (Some(a), Some(b)) if a.registrable == b.registrable
        );
        let weighty =
            own.contains(named.as_str()) || named_domain.as_ref().and_then(owner).is_some();
        if !same_site && (!facts.mailing_list || weighty) {
            let display = normalize_address(&named).map_or(named.clone(), |a| a.display());
            reasons.push(SenderReason::NameHasAddress {
                named: display,
                domain: shown.clone(),
            });
            named_brand = named_domain.as_ref().and_then(owner);
        }
    }
    // A brand (not again when the address in the name already named it).
    for brand in names::claimed_brands(name) {
        if sender.is_some_and(|p| owned_by(brand, p))
            || named_brand.is_some_and(|named| named.name == brand.name)
        {
            continue;
        }
        reasons.push(SenderReason::NameClaimsBrand {
            brand: brand.name.to_owned(),
            domain: shown.clone(),
        });
    }
    // A contact's name at another address.
    if writes_to_sender {
        return;
    }
    let Some(key_words) = names::person_name_key(name) else {
        return;
    };
    let sender_site = sender.map(|p| p.registrable.clone());
    let mut by_group: BTreeMap<i64, Vec<&Correspondent>> = BTreeMap::new();
    for correspondent in &context.correspondents {
        by_group
            .entry(correspondent.group)
            .or_default()
            .push(correspondent);
    }
    for (group, members) in by_group {
        if context.sender_group == Some(group) {
            continue;
        }
        let named = members.iter().any(|m| {
            m.names
                .iter()
                .any(|n| names::person_name_key(n).as_ref() == Some(&key_words))
        });
        if !named {
            continue;
        }
        let same_site = members.iter().any(|m| {
            m.address
                .rsplit_once('@')
                .and_then(|(_, d)| registrable_domain(d))
                .is_some_and(|site| Some(site) == sender_site)
        });
        if same_site {
            return;
        }
        let known = members
            .iter()
            .map(|m| m.address.as_str())
            .min()
            .and_then(normalize_address)
            .map(|a| a.display())
            .unwrap_or_default();
        reasons.push(SenderReason::NameOfContact {
            name: name.to_owned(),
            known,
        });
        return;
    }
}

/// A domain the sender's could imitate.
struct Reference<'a> {
    /// Registrable domain, ASCII.
    registrable: String,
    label: String,
    skeleton: String,
    brand: Option<&'a Brand>,
    /// What the warning says it imitates.
    shown: String,
}

fn references<'a>(context: &SenderContext, own_domains: &HashSet<String>) -> Vec<Reference<'a>> {
    let mut refs: Vec<Reference<'a>> = Vec::new();
    // Each brand's main label first: "whatsapp" imitates whatsapp.com, not Meta's domain.
    for main in [true, false] {
        for brand in BRANDS {
            for label in brand.labels {
                if (*label == brand.main_label()) != main {
                    continue;
                }
                refs.push(Reference {
                    registrable: String::new(),
                    label: (*label).to_owned(),
                    skeleton: label_skeleton(label),
                    brand: Some(brand),
                    shown: brand.shown_for(label),
                });
            }
        }
    }
    for brand in BRANDS {
        for domain in brand.domains {
            if let Some(p) = parts(domain) {
                refs.push(Reference {
                    skeleton: label_skeleton(&p.label),
                    label: p.label,
                    registrable: p.registrable,
                    brand: Some(brand),
                    shown: brand.main.to_owned(),
                });
            }
        }
    }
    let mut seen: HashSet<String> = HashSet::new();
    let correspondent_domains = context
        .correspondents
        .iter()
        .filter_map(|c| c.address.rsplit_once('@'))
        .filter_map(|(_, domain)| registrable_domain(domain));
    for registrable in own_domains.iter().cloned().chain(correspondent_domains) {
        if !seen.insert(registrable.clone()) {
            continue;
        }
        if let Some(p) = parts(&registrable) {
            refs.push(Reference {
                skeleton: label_skeleton(&p.label),
                shown: p.shown(),
                label: p.label,
                registrable: p.registrable,
                brand: None,
            });
        }
    }
    refs
}

fn domain_reasons(
    sender: &DomainParts,
    context: &SenderContext,
    own_domains: &HashSet<String>,
    reasons: &mut Vec<SenderReason>,
) {
    let refs = references(context, own_domains);
    let sender_brand = owner(sender);
    let unicode_host = unicode_domain(&sender.host);
    let ascii = (unicode_host != sender.host).then(|| sender.host.clone());
    let sender_skeleton = label_skeleton(&sender.label);
    let international = sender.unicode_label() != sender.label;
    let known = |r: &Reference<'_>| {
        r.registrable == sender.registrable
            || r.brand
                .is_some_and(|b| sender_brand.is_some_and(|s| s.name == b.name))
    };
    let mut lookalike = None;
    for reference in &refs {
        if known(reference) || reference.label == sender.label {
            // The same domain, the brand's own, or another suffix only (gmx.de, gmx.net).
            continue;
        }
        let min = if reference.brand.is_some() { 3 } else { 4 };
        if reference.skeleton.chars().count() >= min
            && same_skeleton(&reference.skeleton, &sender_skeleton)
        {
            lookalike = Some((
                reference,
                if international {
                    LookalikeKind::Script
                } else {
                    LookalikeKind::Letters
                },
            ));
            break;
        }
        if reference.brand.is_some_and(|b| b.distinctive)
            && sender.label.contains('-')
            && sender
                .label
                .split('-')
                .any(|part| same_skeleton(&label_skeleton(part), &reference.skeleton))
        {
            lookalike = Some((reference, LookalikeKind::AddedWord));
            break;
        }
    }
    if let Some((reference, how)) = lookalike {
        reasons.push(SenderReason::Lookalike {
            domain: sender.shown(),
            ascii: (sender.shown() != sender.registrable).then(|| sender.registrable.clone()),
            imitates: reference.shown.clone(),
            how,
        });
    }

    // A known domain, or a distinctive brand's name, in front of a foreign registrable domain.
    let sub = &sender.sub;
    let mut in_front = None;
    'outer: for start in 0..sub.len() {
        for end in (start + 2)..=sub.len() {
            let candidate = sub[start..end].join(".");
            let Some(p) = parts(&candidate) else {
                continue;
            };
            if p.registrable != candidate {
                continue;
            }
            if let Some(brand) = owner(&p).filter(|b| sender_brand.is_none_or(|s| s.name != b.name))
            {
                in_front = Some(brand.main.to_owned());
                break 'outer;
            }
            if own_domains.contains(&p.registrable)
                || refs
                    .iter()
                    .any(|r| r.brand.is_none() && r.registrable == p.registrable)
            {
                in_front = Some(p.shown());
                break 'outer;
            }
        }
    }
    if in_front.is_none() {
        in_front = sub.iter().find_map(|label| {
            let skeleton = label_skeleton(label);
            refs.iter()
                .filter(|r| r.brand.is_some_and(|b| b.distinctive) && !known(r))
                .find(|r| same_skeleton(&r.skeleton, &skeleton))
                .map(|r| r.shown.clone())
        });
    }
    if let Some(named) = in_front {
        reasons.push(SenderReason::DomainInSubdomain {
            domain: unicode_host.clone(),
            named,
            actual: sender.shown(),
        });
    }

    // Letters of other alphabets that imitate nothing the app knows.
    let has_lookalike = reasons
        .iter()
        .any(|r| matches!(r, SenderReason::Lookalike { .. }));
    if !has_lookalike
        && let Some(ascii) = ascii
        && unicode_host
            .split('.')
            .any(|label| mixes_scripts(label) || imitates_latin(label))
    {
        reasons.push(SenderReason::ForeignLetters {
            domain: unicode_host,
            ascii,
        });
    }
}
