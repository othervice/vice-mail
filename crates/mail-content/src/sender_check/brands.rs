//! The built-in list of commonly impersonated brands (decision 0092): small and conservative.
//!
//! A brand is named in a display name by one of its `phrases` (folded words, compared after the
//! same look-alike mapping as the name, see `names::name_words`). Its mail comes from a domain
//! it owns: one of `domains`, or one of its `labels` in front of `com`, `net`, `org` or a
//! country code (`paypal.de`, `amazon.co.uk`), or for groups of regional institutes a label
//! containing one of `family` (`sparkasse-koelnbonn.de`, `volksbank-mittelhessen.de`).
//! Free mail services of a brand (`gmail.com`, `outlook.com`, `icloud.com`, `t-online.de`) are
//! deliberately not among its domains: anyone can have an address there.
//!
//! Names that are also ordinary words or names, and brands with franchise shops and partners,
//! match only `strict`ly: the display name holds nothing but the brand and service words
//! ("Microsoft Account Team", not "Contoso – Microsoft Partner"). Short or ambiguous names
//! match only in their own spelling (`case`): "ING", not the German title "Ing.".

/// How a phrase must be written in the original display name.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) enum Case {
    /// Any case.
    Any,
    /// Every letter upper case ("ING", "UPS", "DPD").
    Upper,
    /// First letter upper case ("Meta", "META").
    Capital,
}

/// One brand.
#[derive(Debug)]
pub(crate) struct Brand {
    /// As the warning names it.
    pub name: &'static str,
    /// The domain a look-alike is said to imitate.
    pub main: &'static str,
    /// Phrases naming the brand (space-separated folded words).
    pub phrases: &'static [&'static str],
    pub case: Case,
    /// Only when the name holds nothing but the brand and service words.
    pub strict: bool,
    /// Words that may stand next to the brand in a strict match, besides the generic ones.
    pub words: &'static [&'static str],
    /// Registrable labels accepted in front of `com`, `net`, `org` or a country code.
    pub labels: &'static [&'static str],
    /// Further registrable domains of the brand.
    pub domains: &'static [&'static str],
    /// Substrings of the registrable label of regional members.
    pub family: &'static [&'static str],
    /// The labels are distinctive enough that `<label>-<word>` and `<label>` as a subdomain of
    /// a foreign domain count as imitation.
    pub distinctive: bool,
}

impl Brand {
    /// The registrable label of the main domain (`paypal` of `paypal.com`).
    pub fn main_label(&self) -> &'static str {
        self.main.split('.').next().unwrap_or(self.main)
    }

    /// The domain a look-alike of `label` is said to imitate: the main domain for its label,
    /// otherwise the label with the main domain's suffix (`deutschepost.de`).
    pub fn shown_for(&self, label: &str) -> String {
        if label == self.main_label() {
            return self.main.to_owned();
        }
        let suffix = self.main.split_once('.').map_or("com", |(_, s)| s);
        format!("{label}.{suffix}")
    }
}

const fn brand(name: &'static str, main: &'static str) -> Brand {
    Brand {
        name,
        main,
        phrases: &[],
        case: Case::Any,
        strict: false,
        words: &[],
        labels: &[],
        domains: &[],
        family: &[],
        distinctive: false,
    }
}

/// Words that may accompany a brand in a strict match (folded; compared after the look-alike
/// mapping): service, team, country and company words in German and English.
pub(crate) const SERVICE_WORDS: &[&str] = &[
    "service",
    "services",
    "support",
    "team",
    "teams",
    "security",
    "sicherheit",
    "sicherheitsteam",
    "sicherheitsdienst",
    "kundenservice",
    "kundendienst",
    "kundenbetreuung",
    "kunden",
    "customer",
    "customers",
    "care",
    "help",
    "hilfe",
    "helpdesk",
    "info",
    "infos",
    "information",
    "informationen",
    "notification",
    "notifications",
    "benachrichtigung",
    "benachrichtigungen",
    "alert",
    "alerts",
    "warnung",
    "hinweis",
    "mitteilung",
    "mitteilungen",
    "nachricht",
    "account",
    "accounts",
    "konto",
    "kundenkonto",
    "online",
    "banking",
    "onlinebanking",
    "billing",
    "rechnung",
    "rechnungen",
    "zahlung",
    "zahlungen",
    "payment",
    "payments",
    "verification",
    "verifizierung",
    "bestatigung",
    "center",
    "centre",
    "official",
    "offiziell",
    "no",
    "reply",
    "noreply",
    "donotreply",
    "do",
    "not",
    "de",
    "ch",
    "at",
    "com",
    "deutschland",
    "germany",
    "schweiz",
    "suisse",
    "svizzera",
    "switzerland",
    "osterreich",
    "austria",
    "inc",
    "ag",
    "gmbh",
    "se",
    "ltd",
    "llc",
    "the",
    "der",
    "die",
    "das",
    "dein",
    "deine",
    "ihr",
    "ihre",
    "your",
    "von",
    "vom",
    "from",
    "via",
    "und",
    "and",
    "abteilung",
    "department",
    "verwaltung",
    "admin",
    "administrator",
    "mail",
    "email",
    "e",
    "news",
    "newsletter",
    "update",
    "updates",
    "system",
];

/// The brands (decision 0092 lists why each one is here and how it matches).
pub(crate) static BRANDS: &[Brand] = &[
    Brand {
        phrases: &["paypal"],
        labels: &["paypal"],
        distinctive: true,
        ..brand("PayPal", "paypal.com")
    },
    Brand {
        phrases: &["amazon"],
        labels: &["amazon"],
        domains: &["amazon.jobs", "amazonaws.com", "primevideo.com"],
        distinctive: true,
        ..brand("Amazon", "amazon.com")
    },
    // "Apple" is also a word in shop and company names ("Big Apple Pizza"): strict.
    Brand {
        phrases: &["apple", "icloud", "app store"],
        strict: true,
        words: &[
            "id",
            "store",
            "pay",
            "music",
            "tv",
            "one",
            "developer",
            "card",
            "media",
            "itunes",
            "icloud",
            "speicher",
            "storage",
        ],
        labels: &["apple"],
        domains: &["itunes.com"],
        ..brand("Apple", "apple.com")
    },
    // Partners name themselves after Microsoft ("Microsoft Gold Partner"): strict.
    Brand {
        phrases: &[
            "microsoft",
            "office 365",
            "microsoft 365",
            "onedrive",
            "sharepoint",
        ],
        strict: true,
        words: &[
            "365",
            "office",
            "outlook",
            "teams",
            "onedrive",
            "sharepoint",
            "azure",
            "windows",
            "defender",
            "exchange",
            "store",
            "rewards",
            "xbox",
            "entra",
            "authenticator",
            "admin",
            "message",
            "konten",
        ],
        labels: &["microsoft"],
        domains: &[
            "microsoftonline.com",
            "office.com",
            "office365.com",
            "sharepointonline.com",
            "microsoft365.com",
            "microsoftstore.com",
            "xbox.com",
            "azure.com",
        ],
        distinctive: true,
        ..brand("Microsoft", "microsoft.com")
    },
    Brand {
        phrases: &["google", "gmail"],
        strict: true,
        words: &[
            "ads",
            "adwords",
            "workspace",
            "drive",
            "docs",
            "calendar",
            "kalender",
            "pay",
            "play",
            "cloud",
            "one",
            "photos",
            "fotos",
            "maps",
            "meet",
            "chat",
            "store",
            "payments",
            "gmail",
            "konten",
            "community",
        ],
        labels: &["google", "youtube"],
        distinctive: true,
        ..brand("Google", "google.com")
    },
    Brand {
        phrases: &["dhl", "deutsche post"],
        labels: &["dhl", "deutschepost", "dpdhl", "dhlparcel"],
        distinctive: true,
        ..brand("DHL", "dhl.de")
    },
    Brand {
        phrases: &["dpd"],
        case: Case::Upper,
        strict: true,
        words: &[
            "predict",
            "paket",
            "pakete",
            "paketdienst",
            "zustellung",
            "versand",
            "tracking",
            "express",
        ],
        labels: &["dpd", "dpdgroup"],
        distinctive: true,
        ..brand("DPD", "dpd.de")
    },
    Brand {
        phrases: &["ups"],
        case: Case::Upper,
        strict: true,
        words: &[
            "my",
            "choice",
            "quantum",
            "view",
            "express",
            "paket",
            "versand",
            "zustellung",
            "tracking",
        ],
        labels: &["ups"],
        ..brand("UPS", "ups.com")
    },
    // Hermès (hermes.com) and Hermes companies of other trades exist: strict.
    Brand {
        phrases: &["hermes"],
        strict: true,
        words: &[
            "paket",
            "paketshop",
            "versand",
            "zustellung",
            "germany",
            "einrichtungs",
        ],
        labels: &["hermes", "myhermes", "hermesworld"],
        ..brand("Hermes", "myhermes.de")
    },
    // Hundreds of savings banks with their own domains (sparkasse-<place>.de, ksk-…, spk-…).
    Brand {
        phrases: &["sparkasse", "s pushtan"],
        strict: true,
        words: &["pushtan", "app", "s", "filiale", "beratung", "berater"],
        labels: &["sparkasse"],
        domains: &["dsgv.de"],
        family: &["sparkasse", "spk", "ksk"],
        ..brand("Sparkasse", "sparkasse.de")
    },
    // Cooperative banks, likewise regional (volksbank-<place>.de, vr-bank-…, vb-…, rb-…).
    Brand {
        phrases: &[
            "volksbank",
            "vr bank",
            "vrbank",
            "raiffeisenbank",
            "volks und raiffeisenbank",
        ],
        strict: true,
        words: &["securego", "app", "filiale", "beratung", "berater", "eg"],
        labels: &["vr", "volksbank"],
        domains: &["atruvia.de", "dzbank.de"],
        family: &[
            "volksbank",
            "voba",
            "vrbank",
            "vr-",
            "vb-",
            "raiffeisen",
            "rb-",
        ],
        ..brand("Volksbank", "vr.de")
    },
    Brand {
        phrases: &["postfinance"],
        labels: &["postfinance"],
        distinctive: true,
        ..brand("PostFinance", "postfinance.ch")
    },
    Brand {
        phrases: &["swisscom"],
        labels: &["swisscom"],
        distinctive: true,
        ..brand("Swisscom", "swisscom.ch")
    },
    // Telekom shops of franchise partners carry the name: strict.
    Brand {
        phrases: &["telekom", "deutsche telekom", "t mobile"],
        strict: true,
        words: &[
            "magenta",
            "magentatv",
            "mobilfunk",
            "festnetz",
            "rechnungonline",
        ],
        labels: &["telekom", "t-mobile"],
        ..brand("Telekom", "telekom.de")
    },
    Brand {
        phrases: &["vodafone"],
        strict: true,
        words: &["kabel", "mobilfunk", "festnetz", "gigacube", "giga"],
        labels: &["vodafone"],
        ..brand("Vodafone", "vodafone.de")
    },
    Brand {
        phrases: &["netflix"],
        labels: &["netflix"],
        distinctive: true,
        ..brand("Netflix", "netflix.com")
    },
    Brand {
        phrases: &["ebay"],
        labels: &["ebay"],
        domains: &["ebay-kleinanzeigen.de"],
        distinctive: true,
        ..brand("eBay", "ebay.com")
    },
    // "Ing." is a German title ("Dipl.-Ing."): only "ING" in capitals, and strict.
    Brand {
        phrases: &["ing", "ing diba"],
        case: Case::Upper,
        strict: true,
        words: &["diba", "bank", "direkt"],
        labels: &["ing", "ing-diba"],
        ..brand("ING", "ing.de")
    },
    Brand {
        phrases: &["n26"],
        labels: &["n26"],
        distinctive: true,
        ..brand("N26", "n26.com")
    },
    Brand {
        phrases: &["commerzbank"],
        labels: &["commerzbank"],
        distinctive: true,
        ..brand("Commerzbank", "commerzbank.de")
    },
    Brand {
        phrases: &["deutsche bank"],
        labels: &["deutsche-bank", "deutschebank"],
        domains: &["db.com"],
        ..brand("Deutsche Bank", "deutsche-bank.de")
    },
    Brand {
        phrases: &["revolut"],
        labels: &["revolut"],
        distinctive: true,
        ..brand("Revolut", "revolut.com")
    },
    Brand {
        phrases: &["klarna"],
        labels: &["klarna"],
        distinctive: true,
        ..brand("Klarna", "klarna.com")
    },
    Brand {
        phrases: &["docusign"],
        labels: &["docusign"],
        distinctive: true,
        ..brand("DocuSign", "docusign.com")
    },
    Brand {
        phrases: &["dropbox"],
        labels: &["dropbox", "dropboxmail"],
        distinctive: true,
        ..brand("Dropbox", "dropbox.com")
    },
    // "Adobe" is also a building material: strict.
    Brand {
        phrases: &["adobe"],
        strict: true,
        words: &[
            "acrobat", "sign", "creative", "cloud", "document", "pdf", "reader", "express",
            "stock", "id",
        ],
        labels: &["adobe", "adobesign", "echosign"],
        ..brand("Adobe", "adobe.com")
    },
    // "Meta" is also a first name: capitalised, strict.
    Brand {
        phrases: &["meta"],
        case: Case::Capital,
        strict: true,
        words: &[
            "business",
            "for",
            "ads",
            "verified",
            "platforms",
            "pay",
            "quest",
            "policy",
            "privacy",
        ],
        labels: &["meta", "facebook", "facebookmail", "instagram", "whatsapp"],
        domains: &["fb.com"],
        ..brand("Meta", "meta.com")
    },
    Brand {
        phrases: &["facebook"],
        labels: &["facebook", "facebookmail", "meta"],
        domains: &["fb.com"],
        distinctive: true,
        ..brand("Facebook", "facebook.com")
    },
    Brand {
        phrases: &["instagram"],
        labels: &["instagram", "facebookmail", "meta"],
        distinctive: true,
        ..brand("Instagram", "instagram.com")
    },
    Brand {
        phrases: &["whatsapp"],
        labels: &["whatsapp", "facebookmail", "meta"],
        distinctive: true,
        ..brand("WhatsApp", "whatsapp.com")
    },
    Brand {
        phrases: &["linkedin"],
        labels: &["linkedin"],
        distinctive: true,
        ..brand("LinkedIn", "linkedin.com")
    },
    // Hotels write "Booking" for their own reservations: only "Booking.com".
    Brand {
        phrases: &["booking com"],
        labels: &["booking"],
        ..brand("Booking.com", "booking.com")
    },
    // German mail providers, phished as often as banks ("Ihr Postfach ist voll").
    Brand {
        phrases: &["gmx"],
        labels: &["gmx"],
        distinctive: true,
        ..brand("GMX", "gmx.net")
    },
    Brand {
        phrases: &["web de"],
        domains: &["web.de"],
        ..brand("WEB.DE", "web.de")
    },
];

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_table_is_consistent() {
        for brand in BRANDS {
            assert!(!brand.phrases.is_empty(), "{}", brand.name);
            assert!(
                !brand.labels.is_empty() || !brand.domains.is_empty(),
                "{}",
                brand.name
            );
            for text in brand
                .phrases
                .iter()
                .chain(brand.words)
                .chain(brand.labels)
                .chain(brand.domains)
                .chain(brand.family)
            {
                assert_eq!(*text, text.to_lowercase(), "{}: {text}", brand.name);
                assert!(text.is_ascii(), "{}: {text}", brand.name);
            }
        }
        for word in SERVICE_WORDS {
            assert_eq!(*word, word.to_lowercase());
        }
    }
}
