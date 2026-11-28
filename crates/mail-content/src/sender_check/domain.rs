//! Domains of sender addresses: the registrable domain (Public Suffix List), the look-alike
//! skeleton of a label, and which brand owns a domain.

use crate::contacts::unicode_domain;
use crate::fold;

use super::brands::{BRANDS, Brand};

/// A host split at its registrable domain. All parts in ASCII lower case (IDNA).
#[derive(Debug, Clone, PartialEq, Eq)]
pub(crate) struct DomainParts {
    /// The whole host (`mail.paypal.co.uk`).
    pub host: String,
    /// The registrable domain (`paypal.co.uk`).
    pub registrable: String,
    /// Its label in front of the public suffix (`paypal`).
    pub label: String,
    /// The public suffix (`co.uk`).
    pub suffix: String,
    /// The labels in front of the registrable domain (`["mail"]`).
    pub sub: Vec<String>,
}

impl DomainParts {
    /// The registrable domain in Unicode (punycode decoded), as the warning shows it.
    pub fn shown(&self) -> String {
        unicode_domain(&self.registrable)
    }

    /// The registrable label in Unicode.
    pub fn unicode_label(&self) -> String {
        unicode_domain(&self.label)
    }
}

/// Splits an ASCII host (lower case, as `normalize_address` gives the domain). `None` for IP
/// literals, single labels and hosts without a registrable part.
pub(crate) fn parts(host: &str) -> Option<DomainParts> {
    let host = host.trim().trim_end_matches('.').to_ascii_lowercase();
    if host.is_empty()
        || host.starts_with('[')
        || host.split('.').count() < 2
        || host.split('.').any(str::is_empty)
        || host.parse::<std::net::Ipv4Addr>().is_ok()
    {
        return None;
    }
    let registrable = psl::domain_str(&host)?.to_owned();
    let suffix = psl::suffix_str(&host)?.to_owned();
    let label = registrable
        .strip_suffix(&suffix)?
        .strip_suffix('.')?
        .to_owned();
    if label.is_empty() || label.contains('.') {
        return None;
    }
    let sub: Vec<String> = host
        .strip_suffix(&registrable)
        .map(|rest| rest.trim_end_matches('.'))
        .filter(|rest| !rest.is_empty())
        .map(|rest| rest.split('.').map(str::to_owned).collect())
        .unwrap_or_default();
    Some(DomainParts {
        host,
        registrable,
        label,
        suffix,
        sub,
    })
}

/// The registrable domain of an ASCII host (`mail.paypal.co.uk` → `paypal.co.uk`).
pub fn registrable_domain(host: &str) -> Option<String> {
    parts(host).map(|p| p.registrable)
}

/// Whether a public suffix is one a brand's label is accepted with: `com`, `net`, `org` or a
/// country code, also below one (`co.uk`, `com.au`).
fn ordinary_suffix(suffix: &str) -> bool {
    let top = suffix.rsplit('.').next().unwrap_or(suffix);
    matches!(top, "com" | "net" | "org")
        || (top.len() == 2 && top.bytes().all(|b| b.is_ascii_lowercase()))
}

/// Whether `brand` owns the domain (see `brands` for the rules).
pub(crate) fn owned_by(brand: &Brand, domain: &DomainParts) -> bool {
    if brand.domains.contains(&domain.registrable.as_str()) {
        return true;
    }
    if !ordinary_suffix(&domain.suffix) {
        return false;
    }
    brand.labels.contains(&domain.label.as_str())
        || brand.family.iter().any(|part| {
            if part.ends_with('-') {
                domain.label.starts_with(part) || domain.label.contains(&format!("-{part}"))
            } else {
                domain.label.contains(part)
            }
        })
}

/// The brand that owns the domain, if any.
pub(crate) fn owner(domain: &DomainParts) -> Option<&'static Brand> {
    BRANDS.iter().find(|brand| owned_by(brand, domain))
}

/// Look-alike characters of other scripts and their Latin twin (lower case; folding runs
/// first). The same characters `links::LOOKALIKES` warns about in link targets.
const CONFUSABLES: &[(char, char)] = &[
    // Cyrillic
    ('а', 'a'),
    ('в', 'b'),
    ('е', 'e'),
    ('к', 'k'),
    ('м', 'm'),
    ('н', 'h'),
    ('о', 'o'),
    ('р', 'p'),
    ('с', 'c'),
    ('т', 't'),
    ('у', 'y'),
    ('х', 'x'),
    ('ѕ', 's'),
    ('і', 'i'),
    ('ї', 'i'),
    ('ј', 'j'),
    ('һ', 'h'),
    ('ԁ', 'd'),
    ('ԛ', 'q'),
    ('ԝ', 'w'),
    ('ӏ', 'l'),
    ('ү', 'y'),
    ('ь', 'b'),
    ('ꙇ', 'i'),
    // Greek
    ('α', 'a'),
    ('ο', 'o'),
    ('ν', 'v'),
    ('ρ', 'p'),
    ('ι', 'i'),
    ('κ', 'k'),
    ('υ', 'u'),
    ('χ', 'x'),
    ('ϲ', 'c'),
    ('ε', 'e'),
    ('ω', 'w'),
    ('τ', 't'),
    ('η', 'n'),
    // Armenian
    ('օ', 'o'),
    ('ս', 'u'),
    ('զ', 'q'),
    ('հ', 'h'),
    ('ո', 'n'),
    ('ց', 'g'),
    ('ա', 'w'),
    // Latin look-alikes outside ASCII
    ('ɡ', 'g'),
    ('ɑ', 'a'),
    ('ı', 'i'),
    ('ȷ', 'j'),
    ('ɩ', 'i'),
    ('ʟ', 'l'),
    ('ɪ', 'i'),
    ('ᴏ', 'o'),
    ('ⅰ', 'i'),
    ('ⅼ', 'l'),
    ('ꞁ', 'l'),
    ('ſ', 'f'),
];

/// One character as its Latin twin, if it is a look-alike.
pub(crate) fn latin_twin(c: char) -> Option<char> {
    CONFUSABLES
        .iter()
        .find(|(from, _)| *from == c)
        .map(|(_, to)| *to)
}

/// What a text looks like, for comparing look-alikes: folded (case, accents), characters of
/// other scripts as their Latin twin, `0` as `o`, hyphens and dots dropped, and the letter
/// pairs that read as one letter (`rn` → `m`, `vv` → `w`). A `1` stays: it reads as `l` or `i`
/// (see [`same_skeleton`]).
pub(crate) fn skeleton(text: &str) -> String {
    let mut mapped = String::with_capacity(text.len());
    for c in fold(text).chars() {
        let c = latin_twin(c).unwrap_or(c);
        match c {
            '0' => mapped.push('o'),
            '-' | '.' | '_' => {}
            c => mapped.push(c),
        }
    }
    mapped.replace("rn", "m").replace("vv", "w")
}

/// Whether two skeletons read the same: equal, where a `1` may stand for `l` or `i`
/// (`paypa1`, `netfl1x`).
pub(crate) fn same_skeleton(a: &str, b: &str) -> bool {
    a.chars().count() == b.chars().count()
        && a.chars()
            .zip(b.chars())
            .all(|(x, y)| x == y || matches!((x, y), ('1', 'l' | 'i') | ('l' | 'i', '1')))
}

/// The skeleton of a registrable label in ASCII (punycode decoded first).
pub(crate) fn label_skeleton(ascii_label: &str) -> String {
    skeleton(&unicode_domain(ascii_label))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registrable_domains_follow_the_public_suffix_list() {
        for (host, registrable) in [
            ("paypal.com", "paypal.com"),
            ("mail.paypal.co.uk", "paypal.co.uk"),
            ("em.amazon.com.au", "amazon.com.au"),
            ("Bounce.Example.ORG.", "example.org"),
            ("user.github.io", "user.github.io"),
            ("contoso.onmicrosoft.com", "onmicrosoft.com"),
            ("xn--mnchen-3ya.de", "xn--mnchen-3ya.de"),
            ("mx.evil.example", "evil.example"),
        ] {
            assert_eq!(
                registrable_domain(host).as_deref(),
                Some(registrable),
                "{host}"
            );
        }
        for host in ["localhost", "192.168.1.1", "[::1]", "", ".", "a..b"] {
            assert_eq!(registrable_domain(host), None, "{host:?}");
        }
        let p = parts("paypal.com.evil.example").expect("parts");
        assert_eq!(p.registrable, "evil.example");
        assert_eq!(p.sub, ["paypal", "com"]);
        assert_eq!(p.label, "evil");
        assert_eq!(p.suffix, "example");
    }

    #[test]
    fn skeletons_unify_look_alikes() {
        assert!(same_skeleton(&skeleton("paypa1"), "paypal"));
        assert!(same_skeleton(&skeleton("netfl1x"), "netflix"));
        assert!(!same_skeleton(&skeleton("paypa1"), "paypa"));
        assert_eq!(skeleton("amaz0n"), "amazon");
        assert_eq!(skeleton("rnicrosoft"), "microsoft");
        assert_eq!(skeleton("vvhatsapp"), "whatsapp");
        assert_eq!(skeleton("pay-pal"), "paypal");
        assert_eq!(skeleton("p\u{0430}yp\u{0430}l"), "paypal");
        assert_eq!(skeleton("аррӏе"), "apple");
        assert_eq!(skeleton("päypal"), "paypal");
        assert_eq!(label_skeleton("xn--80ak6aa92e"), "apple");
        // Ordinary words stay apart.
        assert_ne!(skeleton("mail"), skeleton("mall"));
        assert_ne!(skeleton("gmx"), skeleton("gmc"));
    }

    #[test]
    fn brands_own_their_domains() {
        for brand in BRANDS {
            let main = parts(brand.main).expect(brand.main);
            assert!(
                owned_by(brand, &main),
                "{} does not own {}",
                brand.name,
                brand.main
            );
        }
        let own = |host: &str| owner(&parts(host).expect(host)).map(|b| b.name);
        assert_eq!(own("paypal.de"), Some("PayPal"));
        assert_eq!(own("amazon.co.jp"), Some("Amazon"));
        assert_eq!(own("sparkasse-koelnbonn.de"), Some("Sparkasse"));
        assert_eq!(own("kreissparkasse-boeblingen.de"), Some("Sparkasse"));
        assert_eq!(own("vr-bank-mittelhessen.de"), Some("Volksbank"));
        assert_eq!(own("volksbank-mittelhessen.de"), Some("Volksbank"));
        assert_eq!(own("docusign.net"), Some("DocuSign"));
        assert_eq!(own("facebookmail.com"), Some("Meta"));
        // A brand's label with another kind of suffix is not the brand's.
        assert_eq!(own("paypal.xyz"), None);
        assert_eq!(own("paypal-secure.com"), None);
        // Free mail of a brand is not the brand.
        assert_eq!(own("gmail.com"), None);
        assert_eq!(own("outlook.com"), None);
        assert_eq!(own("icloud.com"), None);
        assert_eq!(own("t-online.de"), None);
        // "rb-" only at a word's start.
        assert_eq!(own("herb-shop.de"), None);
    }
}
