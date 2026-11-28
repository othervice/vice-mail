//! What the display name claims: another address, a brand, or a contact's name.

use std::collections::HashSet;
use std::sync::LazyLock;

use crate::{fold, normalize_address, strip_hidden_chars};

use super::brands::{BRANDS, Brand, Case, SERVICE_WORDS};
use super::domain::{latin_twin, same_skeleton, skeleton};

/// One word of a display name: as written (hidden characters removed) and as compared.
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct Word {
    pub written: String,
    pub skeleton: String,
}

/// The words of a display name for brand matching. An upper-case `I` after a lower-case letter
/// reads as `l` ("PayPaI"); runs of single letters are joined ("P a y P a l").
pub(crate) fn name_words(name: &str) -> Vec<Word> {
    let visible = strip_hidden_chars(name).text;
    let mut words: Vec<Word> = Vec::new();
    for raw in visible.split(|c: char| !c.is_alphanumeric() && latin_twin(c).is_none()) {
        if raw.is_empty() {
            continue;
        }
        // An upper-case `I` right after a lower-case letter reads as `l` ("PayPaI"); at a
        // word's start it is an I ("Ihre", "Info").
        let mut shaped = String::with_capacity(raw.len());
        let mut after_lower = false;
        for c in raw.chars() {
            shaped.push(if c == 'I' && after_lower { 'l' } else { c });
            after_lower = c.is_lowercase();
        }
        let has_letter = raw.chars().any(char::is_alphabetic);
        let skeleton = if has_letter {
            skeleton(&shaped)
        } else {
            fold(&shaped)
        };
        if skeleton.is_empty() {
            continue;
        }
        words.push(Word {
            written: raw.to_owned(),
            skeleton,
        });
    }
    join_spaced_letters(words)
}

/// "P a y P a l" → one word "PayPal" (three or more single letters in a row).
fn join_spaced_letters(words: Vec<Word>) -> Vec<Word> {
    let mut out: Vec<Word> = Vec::with_capacity(words.len());
    let mut run: Vec<Word> = Vec::new();
    let flush = |run: &mut Vec<Word>, out: &mut Vec<Word>| {
        if run.len() >= 3 {
            out.push(Word {
                written: run.iter().map(|w| w.written.as_str()).collect(),
                skeleton: skeleton(&run.iter().map(|w| w.skeleton.as_str()).collect::<String>()),
            });
            run.clear();
        } else {
            out.append(run);
        }
    };
    for word in words {
        if word.written.chars().count() == 1 {
            run.push(word);
        } else {
            flush(&mut run, &mut out);
            out.push(word);
        }
    }
    flush(&mut run, &mut out);
    out
}

/// Words of a phrase or word list, compared like the name's.
fn phrase_words(phrase: &str) -> Vec<String> {
    phrase.split(' ').map(skeleton).collect()
}

static SERVICE: LazyLock<HashSet<String>> =
    LazyLock::new(|| SERVICE_WORDS.iter().map(|w| skeleton(w)).collect());

fn case_fits(case: Case, written: &str) -> bool {
    match case {
        Case::Any => true,
        Case::Upper => !written.chars().any(char::is_lowercase),
        Case::Capital => written.chars().next().is_some_and(char::is_uppercase),
    }
}

/// The brands the display name claims (at most two, in table order).
pub(crate) fn claimed_brands(name: &str) -> Vec<&'static Brand> {
    let words = name_words(name);
    if words.is_empty() {
        return Vec::new();
    }
    let mut found = Vec::new();
    for brand in BRANDS {
        if claims(brand, &words) {
            found.push(brand);
            if found.len() == 2 {
                break;
            }
        }
    }
    found
}

fn claims(brand: &Brand, words: &[Word]) -> bool {
    let extra: HashSet<String> = brand.words.iter().map(|w| skeleton(w)).collect();
    let mut covered = vec![false; words.len()];
    let mut matched = false;
    for phrase in brand.phrases {
        let parts = phrase_words(phrase);
        let len = parts.len();
        if len == 0 || words.len() < len {
            continue;
        }
        for start in 0..=words.len() - len {
            let window = &words[start..start + len];
            let equal = window
                .iter()
                .zip(&parts)
                .all(|(word, part)| same_skeleton(&word.skeleton, part));
            if equal && window.iter().all(|w| case_fits(brand.case, &w.written)) {
                matched = true;
                for flag in &mut covered[start..start + len] {
                    *flag = true;
                }
            }
        }
        // "PayPalService", "AmazonSupport": the brand glued to a service word.
        if len == 1 && parts[0].len() >= 4 && brand.case == Case::Any {
            for (i, word) in words.iter().enumerate() {
                let glued = word
                    .skeleton
                    .strip_prefix(parts[0].as_str())
                    .or_else(|| word.skeleton.strip_suffix(parts[0].as_str()))
                    .is_some_and(|rest| !rest.is_empty() && SERVICE.contains(rest));
                if glued {
                    matched = true;
                    covered[i] = true;
                }
            }
        }
    }
    if !matched {
        return false;
    }
    if !brand.strict {
        return true;
    }
    words.iter().zip(&covered).all(|(word, covered)| {
        *covered || SERVICE.contains(&word.skeleton) || extra.contains(&word.skeleton)
    })
}

/// An address written in the display name other than the sender's own (normalised key).
pub(crate) fn address_in_name(name: &str, sender_key: &str) -> Option<String> {
    let visible = strip_hidden_chars(name).text;
    visible
        .split(|c: char| {
            c.is_whitespace()
                || matches!(
                    c,
                    '<' | '>' | '(' | ')' | '[' | ']' | '"' | '\'' | ',' | ';'
                )
        })
        .filter(|token| token.contains('@'))
        .map(|token| {
            token
                .trim_start_matches("mailto:")
                .trim_matches(|c: char| matches!(c, '.' | ':' | '!' | '?'))
        })
        .filter_map(normalize_address)
        .map(|address| address.key)
        .find(|key| key != sender_key)
}

/// A person's name for comparing with contacts: the folded words, sorted, only for names of
/// at least two words with five letters or more ("Anna Schmidt", "Schmidt, Anna") that are not
/// only service words ("Customer Service").
pub(crate) fn person_name_key(name: &str) -> Option<Vec<String>> {
    let visible = strip_hidden_chars(name).text;
    let folded = fold(&visible);
    let mut words: Vec<String> = folded
        .split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(str::to_owned)
        .collect();
    let letters: usize = words.iter().map(|w| w.chars().count()).sum();
    if words.len() < 2 || letters < 5 || words.iter().all(|w| w.chars().count() < 2) {
        return None;
    }
    // "Customer Service", "Kundenservice Team": a role many senders share, not a person.
    if words.iter().all(|w| SERVICE.contains(&skeleton(w))) {
        return None;
    }
    words.sort();
    Some(words)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn brands(name: &str) -> Vec<&'static str> {
        claimed_brands(name).iter().map(|b| b.name).collect()
    }

    #[test]
    fn brands_in_names() {
        for (name, brand) in [
            ("PayPal", "PayPal"),
            ("PayPal Service", "PayPal"),
            ("paypal.de", "PayPal"),
            ("PayPaI Kundenservice", "PayPal"),
            ("P a y P a l", "PayPal"),
            ("Pay\u{200B}Pal", "PayPal"),
            ("PayPal ✅ Sicherheit", "PayPal"),
            ("PayPalService", "PayPal"),
            ("P\u{0430}yP\u{0430}l", "PayPal"),
            ("Amazon.de", "Amazon"),
            ("Amaz0n Prime", "Amazon"),
            ("Microsoft Account Team", "Microsoft"),
            ("Microsoft 365", "Microsoft"),
            ("Sparkasse Kundenservice", "Sparkasse"),
            ("Ihre Sparkasse", "Sparkasse"),
            ("Volksbank", "Volksbank"),
            ("DHL Express", "DHL"),
            ("Deutsche Post", "DHL"),
            ("ING", "ING"),
            ("ING-DiBa", "ING"),
            ("DPD Predict", "DPD"),
            ("Meta Business Support", "Meta"),
            ("Booking.com", "Booking.com"),
            ("Deutsche Bank Online", "Deutsche Bank"),
            ("WEB.DE", "WEB.DE"),
            ("GMX Sicherheitsteam", "GMX"),
            ("Apple Support", "Apple"),
            ("App Store", "Apple"),
            ("Google Workspace", "Google"),
        ] {
            assert_eq!(brands(name).first().copied(), Some(brand), "{name:?}");
        }
    }

    #[test]
    fn ordinary_names_claim_no_brand() {
        for name in [
            "Anna Schmidt",
            "Jürgen Müller",
            "Dipl.-Ing. Hans Meier",
            "Meta Schmidt",
            "Big Apple Pizza",
            "Appie",
            "Contoso – Microsoft Gold Partner",
            "Telekom Shop Musterstadt",
            "Vodafone Shop Bahnhofstraße",
            "Hotel Adler Booking",
            "Booking Department",
            "Adobe Lehmbau GmbH",
            "Ups, da ging was schief",
            "Hermes Arzneimittel",
            "Google Ads Agentur Müller",
            "Sparkassen-Immobilien Musterstadt",
            "Weekly Outlook",
            "Mail Team",
            "Webdesign Müller",
            "Apple Seed Kindergarten",
        ] {
            assert!(brands(name).is_empty(), "{name:?}: {:?}", brands(name));
        }
    }

    #[test]
    fn addresses_in_names() {
        assert_eq!(
            address_in_name("service@paypal.com", "x@evil.example").as_deref(),
            Some("service@paypal.com")
        );
        assert_eq!(
            address_in_name("\"PayPal (service@PayPal.com)\"", "x@evil.example").as_deref(),
            Some("service@paypal.com")
        );
        assert_eq!(
            address_in_name("Anna <anna@example.org>", "anna@example.org"),
            None
        );
        assert_eq!(address_in_name("Anna Schmidt", "anna@example.org"), None);
        assert_eq!(address_in_name("@home", "anna@example.org"), None);
    }

    #[test]
    fn person_names() {
        assert_eq!(
            person_name_key("Anna Schmidt"),
            person_name_key("Schmidt, Anna")
        );
        assert_eq!(
            person_name_key("Jürgen Müller"),
            person_name_key("JURGEN MULLER")
        );
        assert_eq!(person_name_key("Anna"), None);
        assert_eq!(person_name_key("A B"), None);
        assert!(person_name_key("Li Na Wu").is_some());
        assert_eq!(person_name_key("Customer Service"), None);
        assert_eq!(person_name_key("Kundenservice Team"), None);
        assert_eq!(person_name_key("Support Team"), None);
    }
}
