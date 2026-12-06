//! Signatures and templates of the composer (stage 10, decision 0023): the types that cross
//! the bridge. Signatures are one pool for all identities; every identity has a default for new
//! mails and one for replies and forwards, and a draft can switch to any signature.

use std::fmt;

use serde::{Deserialize, Serialize};
use specta_typescript::Number;

use crate::{Address, ErrorCode, IdentityId, MailColors};

/// Most signatures in the pool.
pub const MAX_SIGNATURES: usize = 200;
/// Most templates.
pub const MAX_TEMPLATES: usize = 500;
/// Most recipients a template prefills (To, Cc and Bcc together, stage 16).
pub const MAX_TEMPLATE_RECIPIENTS: usize = 100;
/// Longest name of a signature or template, in characters.
pub const MAX_SNIPPET_NAME_CHARS: usize = 100;
/// Most images of one signature.
pub const MAX_SIGNATURE_IMAGES: usize = 8;
/// Largest image of a signature (the file as read).
pub const MAX_SIGNATURE_IMAGE_BYTES: u64 = 64 * 1024;
/// Largest total of a signature's images; with the HTML it fits a sync record (256 KiB).
pub const MAX_SIGNATURE_IMAGES_BYTES: u64 = 128 * 1024;
/// Stage 28 (decision 0096): largest sanitised HTML of an HTML signature; with its images
/// ([`MAX_SIGNATURE_IMAGES_BYTES`], base64) and text it still fits a sync record (256 KiB).
pub const MAX_HTML_SIGNATURE_BYTES: u32 = 48 * 1024;
/// Stage 28: largest image of an HTML signature (the bytes as stored). Its images together stay
/// within [`MAX_SIGNATURE_IMAGES_BYTES`], at most [`MAX_SIGNATURE_IMAGES`] of them.
pub const MAX_HTML_SIGNATURE_IMAGE_BYTES: u32 = 96 * 1024;
/// Stage 28: largest `.html`/`.htm` file read for an HTML signature (`pickSignatureHtmlFile`).
pub const MAX_SIGNATURE_HTML_FILE_BYTES: u32 = 2 * 1024 * 1024;

/// A lower-case hyphenated UUID, shared by [`SignatureId`] and [`TemplateId`].
pub(crate) fn parse_uuid(text: &str) -> Option<String> {
    let bytes = text.as_bytes();
    let shaped = bytes.len() == 36
        && bytes.iter().enumerate().all(|(i, b)| match i {
            8 | 13 | 18 | 23 => *b == b'-',
            _ => b.is_ascii_hexdigit(),
        });
    shaped.then(|| text.to_ascii_lowercase())
}

pub(crate) fn uuid_from_random(bits: u128) -> String {
    let bits = (bits & !(0xf << 76) & !(0x3 << 62)) | (0x4 << 76) | (0x2 << 62);
    let hex = format!("{bits:032x}");
    format!(
        "{}-{}-{}-{}-{}",
        &hex[0..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..32]
    )
}

macro_rules! uuid_id {
    ($(#[$doc:meta])* $name:ident) => {
        $(#[$doc])*
        #[derive(
            Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord, Serialize, Deserialize,
            specta::Type,
        )]
        #[serde(transparent)]
        pub struct $name(String);

        impl $name {
            /// `None` unless `text` is a hyphenated UUID (any case; kept in lower case).
            pub fn parse(text: &str) -> Option<Self> {
                $crate::snippets::parse_uuid(text).map(Self)
            }

            /// From 128 random bits (the engine draws them), as a UUID v4.
            pub fn from_random(bits: u128) -> Self {
                Self($crate::snippets::uuid_from_random(bits))
            }

            pub fn as_str(&self) -> &str {
                &self.0
            }
        }

        impl fmt::Display for $name {
            fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
                f.write_str(&self.0)
            }
        }
    };
}
/// Also used for the ids of saved searches (stage 7, decision 0026).
pub(crate) use uuid_id;

uuid_id!(
    /// Id of a signature: a UUID, the same on every device (the sync record id). A signature
    /// taken over from a stage 5 text signature has the UUID of its identity.
    SignatureId
);
uuid_id!(
    /// Id of a template: a UUID, the same on every device.
    TemplateId
);

/// An image a signature shows (`<img src="cid:CONTENT_ID">` in its HTML).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignatureImageInfo {
    /// The `Content-ID` of the image part, without angle brackets; the HTML refers to it as
    /// `cid:<contentId>`.
    pub content_id: String,
    pub file_name: String,
    /// `image/png`, `image/jpeg`, `image/gif` or `image/webp` (recognised from the bytes).
    pub mime: String,
    pub size: u32,
}

/// Stage 28 (decision 0096): how a signature is written. `editor`: the signature editor (the
/// allowlist of outgoing mail, no colours); `html`: HTML source with tables, colours and fonts,
/// cleaned with the wider allowlist of HTML signatures and sent as it is.
#[derive(
    Debug, Clone, Copy, Default, PartialEq, Eq, Hash, Serialize, Deserialize, specta::Type,
)]
#[serde(rename_all = "camelCase")]
pub enum SignatureKind {
    #[default]
    Editor,
    Html,
}

impl SignatureKind {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Editor => "editor",
            Self::Html => "html",
        }
    }

    /// From its stored name; anything else is `None`.
    pub fn parse(text: &str) -> Option<Self> {
        match text {
            "editor" => Some(Self::Editor),
            "html" => Some(Self::Html),
            _ => None,
        }
    }
}

/// A signature of the pool.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignatureInfo {
    pub id: SignatureId,
    pub name: String,
    /// Stage 28: `editor` or `html`.
    pub kind: SignatureKind,
    /// `editor`: allowlisted editor HTML; images as `cid:` (see [`SignatureImageData`] for
    /// showing them). `html`: the cleaned HTML source, exactly what is sent (formatted, images
    /// as `cid:` of its own images; show it with `renderSignature`).
    pub html: String,
    /// The plain text (without the `-- ` separator, added when the message is put together).
    pub text: String,
    pub images: Vec<SignatureImageInfo>,
    /// Unix milliseconds.
    #[specta(type = Number)]
    pub updated_at: i64,
}

/// A signature to create (`id` null) or change. The HTML is sanitised with the allowlist of
/// outgoing mail; `cid:` images must name images of this signature.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignatureInput {
    pub id: Option<SignatureId>,
    pub name: String,
    pub html: String,
}

/// What sanitising removed or simplified, for a hint below the editor.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SanitizeReport {
    /// Images dropped (not one of the signature's own `cid:` images: external, `data:`, SVG).
    pub images_removed: u32,
    /// Colours, fonts, sizes, alignment, tables or headings were simplified.
    pub formatting_simplified: bool,
}

/// A saved signature and what sanitising changed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SavedSignature {
    pub signature: SignatureInfo,
    pub notes: SanitizeReport,
}

/// Stage 28 (decision 0096): an HTML signature to create (`id` null) or change (also a
/// signature of the editor, which becomes an HTML signature). `source` is cleaned with the
/// allowlist of HTML signatures; `cid:` images must be the signature's own, `data:` images
/// (PNG, JPEG, GIF, WebP) become its own images. Images from the network (`http`, `https`) are
/// fetched once and become its own images only with `embedRemoteImages`; otherwise, and when
/// one does not arrive, they are removed and named in the report.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct HtmlSignatureInput {
    pub id: Option<SignatureId>,
    pub name: String,
    pub source: String,
    pub embed_remote_images: bool,
}

/// Why an image of an HTML signature is not in the cleaned signature (or, in a preview, would
/// not be kept by saving).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(
    tag = "kind",
    rename_all = "camelCase",
    rename_all_fields = "camelCase"
)]
pub enum SignatureImageProblem {
    /// `cid:` of an image this signature does not have.
    NotOwn,
    /// Not a picture the signature can keep: not PNG, JPEG, GIF or WebP (SVG never), a
    /// damaged `data:` URL, an address of another kind (`file:`, a relative one), no address.
    Unsupported,
    /// From the network, and saving was asked not to fetch it.
    Declined,
    /// From the network, and it did not arrive (not reachable, refused, not a picture, time
    /// limit).
    Unreachable,
    /// Larger than the limit for one image, or than what is left of the limit for all images
    /// together. Saving refuses a `data:` image that is too large (`signature_image_refused`)
    /// and removes an image from the network.
    TooLarge { size: u32, limit: u32 },
    /// More images than a signature may have.
    TooMany { limit: u32 },
}

/// An image of an HTML signature that is removed (or, in a preview, would be).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignatureImageNote {
    /// The image's place among the `<img>` elements of the source, from 1.
    pub index: u32,
    /// Its address for people: a URL from the network, `cid:…`, or the type of a `data:` image
    /// (`data:image/png`); shortened to 200 characters.
    pub source: String,
    pub problem: SignatureImageProblem,
}

/// Stage 28: what cleaning an HTML signature removed, for the hint below the source field.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct HtmlSignatureReport {
    /// Elements removed with their content (`script`, `style`, `form`, …) or unwrapped (their
    /// content stays), by name, each once, in the order found.
    pub removed_elements: Vec<String>,
    /// Attributes removed (`class`, `id`, `onclick`, a value that is not allowed), by name,
    /// each once.
    pub removed_attributes: Vec<String>,
    /// CSS properties removed from `style` attributes (`position`, a value with `url()`, …),
    /// by name, each once.
    pub removed_styles: Vec<String>,
    /// Links whose target is not `http`, `https`, `mailto` or `tel` (`javascript:`, a relative
    /// address): the link is gone, its text stays.
    pub removed_links: u32,
    /// Images removed, in the order of the source.
    pub images: Vec<SignatureImageNote>,
    /// The signature has colours of its own (text, background): the message then declares
    /// `color-scheme: light` only.
    pub has_colors: bool,
}

/// Stage 28: a saved HTML signature and what cleaning removed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SavedHtmlSignature {
    pub signature: SignatureInfo,
    pub report: HtmlSignatureReport,
}

/// Stage 28: the live preview of an HTML signature's source, as it would be saved and sent.
/// Nothing is saved and nothing is loaded from the network: images from the network are listed
/// and shown as empty boxes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct HtmlSignaturePreview {
    /// For `<iframe sandbox="allow-same-origin" srcdoc>`, like a mail (CSP, no scripts, links
    /// as placeholders that open nothing).
    pub srcdoc: String,
    /// How its colours are shown (the canvas behind the frame), as for a mail.
    pub colors: MailColors,
    pub report: HtmlSignatureReport,
    /// Images from the network (absolute `http`/`https` URLs), each once, in the order of the
    /// source: saving fetches them only with `embedRemoteImages`.
    pub remote_images: Vec<String>,
    /// Their hosts, each once, for the question before saving.
    pub remote_hosts: Vec<String>,
}

/// Stage 28: a stored signature (either kind) as the message shows it, for the composer.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct RenderedSignature {
    pub srcdoc: String,
    pub colors: MailColors,
}

/// Stage 28: why an HTML signature was refused. Nothing was saved.
#[derive(Debug, Clone, PartialEq, Eq, thiserror::Error)]
#[non_exhaustive]
pub enum SignatureError {
    /// The cleaned HTML (or the source) is larger than allowed.
    #[error("the signature has {bytes} bytes, at most {limit}")]
    TooLarge { bytes: u64, limit: u64 },
    /// So deeply nested or with so many tags that it is not read.
    #[error("the signature's HTML is too deeply nested or has too many tags")]
    TooComplex,
    /// An image of the source is larger than allowed (one, or all together).
    #[error("the image {name} has {size} bytes, at most {limit}")]
    ImageTooLarge { name: String, size: u64, limit: u64 },
    /// More images than a signature may have.
    #[error("the signature has {count} images, at most {limit}")]
    TooManyImages { count: u32, limit: u32 },
    /// The chosen file is larger than [`MAX_SIGNATURE_HTML_FILE_BYTES`].
    #[error("the file has {size} bytes, at most {limit}")]
    FileTooLarge { size: u64, limit: u64 },
    /// The chosen file is missing, a folder, not text, or could not be read; holds why.
    #[error("the file could not be read: {0}")]
    FileUnreadable(String),
}

impl SignatureError {
    pub fn code(&self) -> ErrorCode {
        match self {
            Self::TooLarge { .. } | Self::TooComplex | Self::FileTooLarge { .. } => {
                ErrorCode::SignatureTooLarge
            }
            Self::ImageTooLarge { .. } | Self::TooManyImages { .. } => {
                ErrorCode::SignatureImageRefused
            }
            Self::FileUnreadable(_) => ErrorCode::SignatureFileUnreadable,
        }
    }

    pub fn message(&self) -> &'static str {
        match self {
            Self::TooLarge { .. } | Self::TooComplex => "The signature is too large.",
            Self::FileTooLarge { .. } => "The file is too large for a signature.",
            Self::ImageTooLarge { .. } => "An image of the signature is too large.",
            Self::TooManyImages { .. } => "The signature has too many images.",
            Self::FileUnreadable(_) => "The file could not be read.",
        }
    }

    pub fn detail(&self) -> Option<String> {
        Some(self.to_string())
    }
}

/// One image of a signature as a `data:` URL, for the signature editor (the editor shows it in
/// place of `cid:<contentId>` and writes `cid:<contentId>` back when saving).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SignatureImageData {
    pub content_id: String,
    pub data_url: String,
}

/// The default signatures of an identity.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct IdentitySignatureDefaults {
    pub identity_id: IdentityId,
    /// For new mails; null = none.
    pub new_signature: Option<SignatureId>,
    /// For replies and forwards; null = none.
    pub reply_signature: Option<SignatureId>,
}

/// A template.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TemplateInfo {
    pub id: TemplateId,
    pub name: String,
    /// May hold placeholders such as `{{first_name}}`.
    pub subject: String,
    /// Allowlisted editor HTML with placeholders.
    pub html: String,
    /// Known placeholders the template uses (`first_name`, `date`, …) and unknown ones.
    pub placeholders: Vec<String>,
    pub unknown_placeholders: Vec<String>,
    /// Stage 16: recipients the template prefills (empty for older templates). Each address
    /// is in one field only; at most [`MAX_TEMPLATE_RECIPIENTS`] together.
    pub to: Vec<Address>,
    pub cc: Vec<Address>,
    pub bcc: Vec<Address>,
    #[specta(type = Number)]
    pub updated_at: i64,
}

/// A template to create (`id` null) or change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct TemplateInput {
    pub id: Option<TemplateId>,
    pub name: String,
    pub subject: String,
    pub html: String,
    /// Stage 16: recipients to prefill; left out = none. Every address must be valid
    /// (`invalid_address` otherwise); an address given twice is kept once, in the first field.
    #[serde(default)]
    pub to: Vec<Address>,
    #[serde(default)]
    pub cc: Vec<Address>,
    #[serde(default)]
    pub bcc: Vec<Address>,
}

/// A saved template and what sanitising changed.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct SavedTemplate {
    pub template: TemplateInfo,
    pub notes: SanitizeReport,
}

/// Something to point out after filling a template.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(
    tag = "kind",
    rename_all = "snake_case",
    rename_all_fields = "camelCase"
)]
pub enum TemplateFillProblem {
    /// `{{name}}` is no known placeholder; it stays as written.
    Unknown { name: String },
    /// No value (for example a recipient without a name) and no fallback: left empty.
    Missing { placeholder: String },
}

/// A template filled for a draft: the composer puts `html` where the cursor is and takes the
/// subject if its own is empty (the draft itself is not changed).
///
/// Stage 16: `to`, `cc` and `bcc` are the draft's recipients with the template's added (the
/// composer sets them as they are): the draft's stay first and unchanged; a template address
/// that is already in any field of the draft is not added again; at most `MAX_RECIPIENTS`
/// together. `recipientsAdded` counts the addresses the template added.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, specta::Type)]
#[serde(rename_all = "camelCase")]
pub struct FilledTemplateInfo {
    pub subject: String,
    /// Editor HTML.
    pub html: String,
    pub text: String,
    pub problems: Vec<TemplateFillProblem>,
    pub to: Vec<Address>,
    pub cc: Vec<Address>,
    pub bcc: Vec<Address>,
    pub recipients_added: u32,
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    #[test]
    fn ids_and_wire_format() {
        let id = SignatureId::from_random(u128::MAX);
        assert_eq!(id.as_str(), "ffffffff-ffff-4fff-bfff-ffffffffffff");
        assert_eq!(
            TemplateId::parse("6F9619FF-8B86-4D11-B42D-00C04FC964FF").map(|t| t.0),
            Some("6f9619ff-8b86-4d11-b42d-00c04fc964ff".to_owned())
        );
        assert!(SignatureId::parse("../x").is_none());
        assert_eq!(
            serde_json::to_value(TemplateFillProblem::Missing {
                placeholder: "first_name".into()
            })
            .expect("json"),
            json!({ "kind": "missing", "placeholder": "first_name" })
        );
        let input: SignatureInput =
            serde_json::from_value(json!({ "id": null, "name": "Work", "html": "<p>A</p>" }))
                .expect("input");
        assert_eq!(input.name, "Work");
    }
}
