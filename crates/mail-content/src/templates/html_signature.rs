//! Stage 28 (decision 0096): HTML signatures from source, as signature generators and company
//! templates write them (table layout, inline CSS with colours and fonts, a logo, links).
//!
//! [`clean_html_signature`] is a second, wider allowlist next to the one of outgoing mail HTML
//! ([`crate::mail_html`]), built on the same parser ([`crate::dom`]), pre-check
//! ([`crate::guard`]) and CSS tokenizer ([`crate::css`]):
//!
//! - **Elements:** tables (`table` … `col`), `div`, `span`, `p`, `br`, `hr`, `a`, `img`, the
//!   text marks (`b` … `sup`), `font`, `center`, `h1`–`h6`, lists, `blockquote`, `pre`, `code`.
//!   Code, nested documents, forms and their fields, media, SVG and MathML go with their content;
//!   everything else is unwrapped (block elements of other kinds become `div`).
//! - **Attributes:** `style` (cleaned), `align`, `valign`, `width`, `height`, `dir`, `title`,
//!   `alt` everywhere; table and cell attributes, `font`'s `color`/`face`/`size`, `href` only
//!   with `http`, `https`, `mailto` or `tel`, `src` only as the caller decides (see below). Every
//!   value is checked against its simple form; no `class`, `id`, event handlers, `background`,
//!   `srcset`, `data-*`.
//! - **Images:** the caller decides for every `<img>` ([`SignatureImageChoice`]): one of the
//!   signature's own pictures (`cid:`), or removed. [`signature_image_source`] reads what a source
//!   points to (`cid:`, a `data:` picture, an address in the network).
//! - **Output:** readable, because it is shown again in the source field after saving and is
//!   sent as it is: block elements on lines of their own, indented, inline content on one line
//!   (a line break after `<br>`). White space is only added or removed where a browser does not
//!   show it (between blocks, at the start and end of a block, around `<br>`); preformatted
//!   content stays as written. Cleaning the output again gives the same output.
//!
//! The result is at most [`MAX_HTML_SIGNATURE_BYTES`]; with its images and text a signature
//! still fits a sync record.

use html5ever::ns;
use mail_model::MAX_HTML_SIGNATURE_BYTES;
use url::Url;

use super::signature::clean_text;
use super::snippet::{MAX_SNIPPET_INPUT_BYTES, SnippetError};
use crate::compose::{SignaturePart, content_id_of, document_parts, is_valid_content_id};
use crate::css;
use crate::dom::{self, Descend, NodeData, Visit};
use crate::guard;
use crate::image::{ImageType, decode_data_url, sniff_image};
use crate::text::html_to_text;

/// How deep kept elements may nest; deeper ones are unwrapped (their content stays).
const MAX_DEPTH: usize = 64;

/// Indentation levels written at most (deeper lines are not indented further).
const MAX_INDENT: usize = 32;

/// Passes of cleaning the output again until it stays the same (see [`clean_html_signature`]).
const MAX_PASSES: usize = 4;

/// Longest `title` or `alt` text kept, in characters.
const MAX_TEXT_ATTRIBUTE_CHARS: usize = 500;

/// Longest image address in a note, in characters.
const MAX_SOURCE_CHARS: usize = 200;

/// Elements that are kept (with their allowed attributes).
const KEPT: &[&str] = &[
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "td",
    "th",
    "caption",
    "colgroup",
    "col",
    "div",
    "span",
    "p",
    "br",
    "hr",
    "a",
    "img",
    "b",
    "strong",
    "i",
    "em",
    "u",
    "s",
    "strike",
    "small",
    "big",
    "sub",
    "sup",
    "font",
    "center",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "ul",
    "ol",
    "li",
    "blockquote",
    "pre",
    "code",
];

/// Elements removed together with their content: code, nested documents, forms and their
/// fields, media and drawings, metadata.
const REMOVED_WITH_CONTENT: &[&str] = &[
    "script",
    "style",
    "head",
    "title",
    "iframe",
    "frame",
    "frameset",
    "noframes",
    "object",
    "embed",
    "applet",
    "param",
    "form",
    "input",
    "button",
    "select",
    "option",
    "optgroup",
    "textarea",
    "datalist",
    "output",
    "keygen",
    "svg",
    "math",
    "video",
    "audio",
    "source",
    "track",
    "canvas",
    "map",
    "area",
    "template",
    "noscript",
    "noembed",
    "link",
    "meta",
    "base",
    "xmp",
    "plaintext",
    "portal",
    "fencedframe",
    "dialog",
];

/// Block elements of other kinds: unwrapped, but as a `div`, so their lines stay apart.
const BECOME_DIV: &[&str] = &[
    "section",
    "article",
    "header",
    "footer",
    "nav",
    "aside",
    "main",
    "address",
    "figure",
    "figcaption",
    "dl",
    "dt",
    "dd",
    "details",
    "summary",
    "fieldset",
    "legend",
    "hgroup",
    "menu",
    "dir",
    "listing",
    "search",
];

/// Elements laid out as blocks: written on lines of their own (unless their style makes them
/// inline).
const BLOCK: &[&str] = &[
    "table",
    "thead",
    "tbody",
    "tfoot",
    "tr",
    "td",
    "th",
    "caption",
    "colgroup",
    "col",
    "div",
    "p",
    "hr",
    "center",
    "h1",
    "h2",
    "h3",
    "h4",
    "h5",
    "h6",
    "ul",
    "ol",
    "li",
    "blockquote",
    "pre",
];

/// Elements without content.
const VOID: &[&str] = &["br", "hr", "col", "img"];

/// Attributes every kept element may have.
const GENERIC_ATTRIBUTES: &[&str] = &[
    "style", "align", "valign", "width", "height", "dir", "title", "alt",
];

/// Attributes of particular elements (besides [`GENERIC_ATTRIBUTES`]); `href` and `src` are
/// decided separately.
const TAG_ATTRIBUTES: &[(&str, &[&str])] = &[
    (
        "table",
        &["border", "cellpadding", "cellspacing", "bgcolor", "role"],
    ),
    ("td", &["colspan", "rowspan", "bgcolor", "nowrap"]),
    ("th", &["colspan", "rowspan", "bgcolor", "nowrap"]),
    ("font", &["color", "face", "size"]),
    ("img", &["border"]),
];

/// Link targets a signature keeps.
const LINK_SCHEMES: &[&str] = &["http", "https", "mailto", "tel"];

/// An HTML signature as stored and sent.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HtmlSignature {
    /// The cleaned, formatted HTML fragment (at most [`MAX_HTML_SIGNATURE_BYTES`]).
    pub html: String,
    /// Its plain text (tables row by row), without the separator line `-- `.
    pub text: String,
    /// It has colours of its own (`color`, `background-color`, `bgcolor`, `<font color>`).
    pub has_colors: bool,
}

/// What cleaning removed (images are reported by the caller, who decides about them).
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct HtmlSignatureNotes {
    /// Elements removed with their content or unwrapped, by name, each once, in order.
    pub removed_elements: Vec<String>,
    /// Attributes removed, by name, each once.
    pub removed_attributes: Vec<String>,
    /// CSS properties removed from `style` attributes, by name, each once.
    pub removed_styles: Vec<String>,
    /// Links whose target is not `http`, `https`, `mailto` or `tel`; their text stays.
    pub removed_links: usize,
}

/// What an image's `src` points to (see [`signature_image_source`]).
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SignatureImageSource {
    /// `cid:` with a Content-ID of the strict syntax ([`crate::is_valid_content_id`]).
    ContentId(String),
    /// A `data:` URL whose bytes are a PNG, JPEG, GIF or WebP picture (recognised by the
    /// bytes, not the declared type).
    Data { kind: ImageType, bytes: Vec<u8> },
    /// An absolute `http` or `https` URL (protocol-relative ones become `https`), as the url
    /// crate writes it.
    Remote(String),
    /// Anything else: another scheme, a relative address, a damaged `data:` URL, SVG.
    Unsupported,
}

/// What becomes of one `<img>`.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum SignatureImageChoice {
    /// Shown as `cid:<id>` (an image of the signature, or of the message). An id that is not of
    /// the strict syntax removes the image.
    ContentId(String),
    /// **Only for a preview that is never stored or sent:** the `http`/`https` address stays,
    /// so the reading pipeline shows an empty box of its size. Anything else removes the image.
    PreviewRemote(String),
    /// The element is removed.
    Remove,
}

/// What `src` points to.
pub fn signature_image_source(src: &str) -> SignatureImageSource {
    let src = src.trim();
    let scheme = src
        .split_once(':')
        .map(|(scheme, _)| scheme.to_ascii_lowercase());
    match scheme.as_deref() {
        Some("cid") => content_id_of(src).map_or(
            SignatureImageSource::Unsupported,
            SignatureImageSource::ContentId,
        ),
        Some("data") => decode_data_url(src, MAX_SNIPPET_INPUT_BYTES)
            .and_then(|bytes| sniff_image(&bytes).map(|kind| (kind, bytes)))
            .map_or(SignatureImageSource::Unsupported, |(kind, bytes)| {
                SignatureImageSource::Data { kind, bytes }
            }),
        _ => remote_url(src).map_or(
            SignatureImageSource::Unsupported,
            SignatureImageSource::Remote,
        ),
    }
}

/// An absolute `http`/`https` URL with a host; `//host/x` as `https:`.
fn remote_url(src: &str) -> Option<String> {
    let url = match src.strip_prefix("//") {
        Some(rest) => Url::parse(&format!("https://{rest}")).ok()?,
        None => Url::parse(src).ok()?,
    };
    (matches!(url.scheme(), "http" | "https") && url.host_str().is_some_and(|h| !h.is_empty()))
        .then(|| url.to_string())
}

/// An image address for people (notes and errors): a URL as written, `cid:…`, or the type of
/// a `data:` URL; at most 200 characters.
pub fn signature_image_label(src: &str) -> String {
    let src = src.trim();
    let label = match src.get(..5) {
        Some(prefix) if prefix.eq_ignore_ascii_case("data:") => src
            .split([';', ','])
            .next()
            .unwrap_or("data:")
            .to_ascii_lowercase(),
        _ => src.to_owned(),
    };
    let label: String = label.chars().filter(|c| !c.is_control()).collect();
    if label.chars().count() > MAX_SOURCE_CHARS {
        let mut short: String = label.chars().take(MAX_SOURCE_CHARS - 1).collect();
        short.push('…');
        short
    } else {
        label
    }
}

/// Cleans the source of an HTML signature (see the module docs). `images` is asked once for
/// every `<img>` in document order with its position (from 1) and its `src` as written.
/// Refused when the source is larger than [`MAX_SNIPPET_INPUT_BYTES`], too deeply nested or
/// has too many tags for the parser ([`SnippetError::TooComplex`]), or the result is larger than
/// [`MAX_HTML_SIGNATURE_BYTES`].
pub fn clean_html_signature(
    source: &str,
    images: &mut dyn FnMut(usize, &str) -> SignatureImageChoice,
) -> Result<(HtmlSignature, HtmlSignatureNotes), SnippetError> {
    if source.len() > MAX_SNIPPET_INPUT_BYTES {
        return Err(SnippetError::TooLarge {
            bytes: source.len(),
            max: MAX_SNIPPET_INPUT_BYTES,
        });
    }
    if guard::check(source).is_err() {
        return Err(SnippetError::TooComplex);
    }
    // Whether the caller kept an address in the network (a preview only); the later passes
    // keep such addresses only then, so nothing stored or sent can gain one.
    let mut kept_remote = false;
    let mut first = |index: usize, src: &str| {
        let choice = images(index, src);
        kept_remote |= matches!(choice, SignatureImageChoice::PreviewRemote(_));
        choice
    };
    let (mut html, notes, mut has_colors) = clean_once(source, &mut first);
    // A tree the parser built (misnested formatting elements, an `<a>` in an `<a>`) or one that
    // lost an element in between may be read differently once written out. Cleaning the output
    // again until it stays the same makes what is stored, sent and shown the same tree: the
    // receiving browser reads exactly what was written. Images are decided already; the later
    // passes keep them.
    for _ in 0..MAX_PASSES {
        let mut keep = |_: usize, src: &str| match signature_image_source(src) {
            SignatureImageSource::ContentId(id) => SignatureImageChoice::ContentId(id),
            SignatureImageSource::Remote(url) if kept_remote => {
                SignatureImageChoice::PreviewRemote(url)
            }
            _ => SignatureImageChoice::Remove,
        };
        let (again, _, colors) = clean_once(&html, &mut keep);
        if again == html {
            break;
        }
        html = again;
        has_colors = colors;
    }
    let max = usize::try_from(MAX_HTML_SIGNATURE_BYTES).unwrap_or(usize::MAX);
    if html.len() > max {
        return Err(SnippetError::TooLarge {
            bytes: html.len(),
            max,
        });
    }
    let text = signature_text(&html);
    Ok((
        HtmlSignature {
            html,
            text,
            has_colors,
        },
        notes,
    ))
}

/// One pass: parse, keep what the allowlist allows, write.
fn clean_once(
    source: &str,
    images: &mut dyn FnMut(usize, &str) -> SignatureImageChoice,
) -> (String, HtmlSignatureNotes, bool) {
    // Parsed without quirks, as the message that contains it (`<!DOCTYPE html>`) is: a table
    // inside a paragraph is read the same way here and there.
    let parsed = dom::parse_document(&format!("<!DOCTYPE html>{source}"));
    let mut builder = Builder::new(images);
    dom::walk(&parsed.document, |visit| match visit {
        Visit::Enter(node) => builder.enter(node),
        Visit::Leave(node) => {
            builder.leave(node);
            Descend::Yes
        }
    });
    let Builder {
        nodes,
        notes,
        has_colors,
        ..
    } = builder;
    (Printer::print(&nodes), notes, has_colors)
}

/// The plain text of a cleaned signature: [`html_to_text`] (tables row by row), cleaned like a
/// signature's text, without a separator line the source had at its start.
fn signature_text(html: &str) -> String {
    let text = clean_text(&html_to_text(html));
    let mut lines = text.lines();
    let first = lines.clone().next().map(str::trim);
    if matches!(first, Some("--" | "—" | "–" | "---")) {
        lines.next();
        return clean_text(&lines.collect::<Vec<_>>().join("\n"));
    }
    text
}

/// The Content-IDs a cleaned signature shows, in order, each once.
pub fn html_signature_content_ids(html: &str) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    if guard::check(html).is_err() {
        return out;
    }
    let parsed = dom::parse_document(&format!("<!DOCTYPE html>{html}"));
    dom::walk(&parsed.document, |visit| {
        if let Visit::Enter(node) = visit
            && dom::html_name(node) == Some("img")
            && let Some(id) = dom::attribute(node, "src").and_then(|src| content_id_of(&src))
            && !out.contains(&id)
        {
            out.push(id);
        }
        Descend::Yes
    });
    out
}

/// A cleaned signature as a mail HTML document of its own, framed as in a message (the font
/// wrapper, the colour schemes): for showing it through the reading pipeline, in the preview and
/// the composer, the way it is sent.
pub fn html_signature_document(signature: &HtmlSignature) -> String {
    document_parts(
        &[],
        Some(SignaturePart {
            html: &signature.html,
            has_colors: signature.has_colors,
        }),
        &[],
    )
}

/// The text of an `.html`/`.htm` file for an HTML signature: UTF-8 (a BOM removed), UTF-16 with
/// a BOM, else Latin-1. `None` for a file that is not text (NUL bytes).
pub fn signature_file_text(bytes: &[u8]) -> Option<String> {
    let utf16 = bytes.starts_with(b"\xFF\xFE") || bytes.starts_with(b"\xFE\xFF");
    if !utf16 && bytes.contains(&0) {
        return None;
    }
    let text = crate::attachment_preview::decode_text(bytes);
    (!text.contains('\0')).then_some(text)
}

// ---------------------------------------------------------------------------------------------
// The kept tree

#[derive(Debug)]
enum Kind {
    Root,
    Element {
        tag: &'static str,
        attrs: Vec<(&'static str, String)>,
        /// Laid out as a block (a block element whose style does not make it inline).
        block: bool,
        /// `pre`, or a `white-space` that keeps spaces and line breaks: written as it is.
        verbatim: bool,
    },
    Text(String),
}

#[derive(Debug)]
struct Node {
    kind: Kind,
    children: Vec<usize>,
}

struct Builder<'a> {
    nodes: Vec<Node>,
    /// Kept elements that are open, from the root.
    open: Vec<usize>,
    /// For every element entered with descent: whether it is in `open`.
    entered: Vec<bool>,
    notes: HtmlSignatureNotes,
    has_colors: bool,
    images: &'a mut dyn FnMut(usize, &str) -> SignatureImageChoice,
    image_count: usize,
    /// The `style` of the attributes read last had `display: none`.
    hidden: bool,
}

impl<'a> Builder<'a> {
    fn new(images: &'a mut dyn FnMut(usize, &str) -> SignatureImageChoice) -> Self {
        Self {
            nodes: vec![Node {
                kind: Kind::Root,
                children: Vec::new(),
            }],
            open: vec![0],
            entered: Vec::new(),
            notes: HtmlSignatureNotes::default(),
            has_colors: false,
            images,
            image_count: 0,
            hidden: false,
        }
    }

    fn parent(&self) -> usize {
        self.open.last().copied().unwrap_or(0)
    }

    fn removed_element(&mut self, name: &str) {
        note(&mut self.notes.removed_elements, name);
    }

    fn removed_attribute(&mut self, name: &str) {
        note(&mut self.notes.removed_attributes, name);
    }

    fn add(&mut self, kind: Kind) -> usize {
        let index = self.nodes.len();
        self.nodes.push(Node {
            kind,
            children: Vec::new(),
        });
        let parent = self.parent();
        if let Some(parent) = self.nodes.get_mut(parent) {
            parent.children.push(index);
        }
        index
    }

    fn text(&mut self, text: &str) {
        let parent = self.parent();
        let last = self
            .nodes
            .get(parent)
            .and_then(|p| p.children.last().copied());
        if let Some(last) = last
            && let Some(Node {
                kind: Kind::Text(existing),
                ..
            }) = self.nodes.get_mut(last)
        {
            existing.push_str(text);
            return;
        }
        self.add(Kind::Text(text.to_owned()));
    }

    fn enter(&mut self, node: &dom::Handle) -> Descend {
        let (name, attrs) = match &node.data {
            NodeData::Document => return Descend::Yes,
            NodeData::Text { contents } => {
                let text = contents.borrow().to_string();
                self.text(&text);
                return Descend::Skip;
            }
            NodeData::Element { name, attrs, .. } => (name, attrs),
            NodeData::Doctype | NodeData::Comment | NodeData::ProcessingInstruction => {
                return Descend::Skip;
            }
        };
        let tag: &str = &name.local;
        if name.ns != ns!(html) {
            self.removed_element(tag);
            return Descend::Skip;
        }
        match tag {
            "html" | "body" => {
                for attr in attrs.borrow().iter() {
                    let attribute = attr.name.local.to_string();
                    self.removed_attribute(&attribute);
                }
                self.entered.push(false);
                Descend::Yes
            }
            "head" => {
                // What a generator's document has in its head (styles, title, meta) is named.
                for child in node.children.borrow().iter() {
                    if let NodeData::Element { name, .. } = &child.data {
                        let child_tag = name.local.to_string();
                        self.removed_element(&child_tag);
                    }
                }
                Descend::Skip
            }
            _ if REMOVED_WITH_CONTENT.contains(&tag) => {
                self.removed_element(tag);
                Descend::Skip
            }
            "img" => {
                self.image(node, &attrs.borrow());
                Descend::Skip
            }
            _ => {
                let kept = KEPT.iter().find(|k| **k == tag).copied();
                let as_div = BECOME_DIV.contains(&tag);
                if kept.is_none() {
                    self.removed_element(tag);
                }
                let Some(kept) = kept.or(as_div.then_some("div")) else {
                    self.entered.push(false);
                    return Descend::Yes;
                };
                // Deeper than any layout needs: the element goes, its content stays.
                if self.open.len() > MAX_DEPTH {
                    self.entered.push(false);
                    return Descend::Yes;
                }
                let mut kept_attrs = self.attributes(kept, &attrs.borrow());
                // What its author hid stays hidden: not shown, not sent.
                if self.hidden {
                    self.removed_element(tag);
                    return Descend::Skip;
                }
                if kept == "a"
                    && let Some(href) = dom::attribute(node, "href")
                {
                    match link_target(&href) {
                        Some(target) => kept_attrs.insert(0, ("href", target)),
                        None => {
                            // Not a link any more; its text stays.
                            self.notes.removed_links += 1;
                            self.entered.push(false);
                            return Descend::Yes;
                        }
                    }
                }
                let index = self.element(kept, kept_attrs);
                if VOID.contains(&kept) {
                    return Descend::Skip;
                }
                self.open.push(index);
                self.entered.push(true);
                Descend::Yes
            }
        }
    }

    fn leave(&mut self, node: &dom::Handle) {
        if !matches!(node.data, NodeData::Element { .. }) {
            return;
        }
        if self.entered.pop() == Some(true) {
            self.open.pop();
        }
    }

    /// Adds a kept element with its attributes (`style` cleaned already).
    fn element(&mut self, tag: &'static str, attrs: Vec<(&'static str, String)>) -> usize {
        let style = attrs
            .iter()
            .find(|(name, _)| *name == "style")
            .map(|(_, value)| css::sanitize_signature_style(value));
        let display = style.as_ref().and_then(|s| s.display.as_deref());
        let inline_display = display.is_some_and(|d| d.starts_with("inline"));
        let white_space = style.as_ref().and_then(|s| s.white_space.as_deref());
        let keeps_spaces =
            white_space.is_some_and(|w| w.starts_with("pre") || w.starts_with("break-spaces"));
        let parent_verbatim = matches!(
            self.nodes.get(self.parent()).map(|n| &n.kind),
            Some(Kind::Element { verbatim: true, .. })
        );
        self.add(Kind::Element {
            tag,
            attrs,
            block: BLOCK.contains(&tag) && !inline_display,
            verbatim: tag == "pre" || keeps_spaces || parent_verbatim,
        })
    }

    fn image(&mut self, node: &dom::Handle, attrs: &[html5ever::Attribute]) {
        self.image_count += 1;
        let src = dom::attribute(node, "src").unwrap_or_default();
        let src = match (self.images)(self.image_count, &src) {
            SignatureImageChoice::ContentId(id) if is_valid_content_id(&id) => {
                format!("cid:{id}")
            }
            SignatureImageChoice::PreviewRemote(url) => match remote_url(&url) {
                Some(url) => url,
                None => return,
            },
            SignatureImageChoice::ContentId(_) | SignatureImageChoice::Remove => return,
        };
        if self.open.len() > MAX_DEPTH {
            return;
        }
        let mut kept = self.attributes("img", attrs);
        if self.hidden {
            self.removed_element("img");
            return;
        }
        kept.insert(0, ("src", src));
        self.element("img", kept);
    }

    /// The allowed attributes of `tag` with checked values, in the order of the source;
    /// `href` and `src` are left to the caller. Removed ones are noted.
    fn attributes(
        &mut self,
        tag: &str,
        attrs: &[html5ever::Attribute],
    ) -> Vec<(&'static str, String)> {
        let own: &[&str] = TAG_ATTRIBUTES
            .iter()
            .find(|(t, _)| *t == tag)
            .map_or(&[], |(_, names)| names);
        let mut out = Vec::new();
        self.hidden = false;
        for attr in attrs {
            let name: &str = &attr.name.local;
            if (tag == "a" && name == "href") || (tag == "img" && name == "src") {
                continue;
            }
            let allowed = GENERIC_ATTRIBUTES
                .iter()
                .chain(own.iter())
                .find(|n| **n == name)
                .copied();
            let Some(allowed) = allowed.filter(|_| attr.name.ns == ns!()) else {
                let full = match &attr.name.prefix {
                    Some(prefix) => format!("{prefix}:{name}"),
                    None => name.to_owned(),
                };
                self.removed_attribute(&full);
                continue;
            };
            if allowed == "style" {
                let style = css::sanitize_signature_style(&attr.value);
                for property in &style.removed {
                    note(&mut self.notes.removed_styles, property);
                }
                if style.has_colors {
                    self.has_colors = true;
                }
                self.hidden |= style.hidden;
                if !style.css.is_empty() {
                    out.push(("style", style.css));
                }
                continue;
            }
            match attribute_value(allowed, &attr.value) {
                Some(value) => {
                    if allowed == "bgcolor" || (tag == "font" && allowed == "color") {
                        self.has_colors = true;
                    }
                    out.push((allowed, value));
                }
                None => self.removed_attribute(allowed),
            }
        }
        out
    }
}

/// Adds `name` to `list` unless it is there (names are short and few).
fn note(list: &mut Vec<String>, name: &str) {
    let name: String = name
        .chars()
        .filter(|c| !c.is_control())
        .take(64)
        .collect::<String>()
        .to_ascii_lowercase();
    if !name.is_empty() && !list.contains(&name) {
        list.push(name);
    }
}

/// A link target a signature keeps: absolute `http`, `https`, `mailto` or `tel`.
fn link_target(href: &str) -> Option<String> {
    let url = Url::parse(href.trim()).ok()?;
    if !LINK_SCHEMES.contains(&url.scheme()) {
        return None;
    }
    if matches!(url.scheme(), "http" | "https") && url.host_str().is_none_or(str::is_empty) {
        return None;
    }
    Some(url.to_string())
}

/// The value of an allowed attribute in its simple form, or `None` (the attribute goes).
fn attribute_value(name: &str, value: &str) -> Option<String> {
    let value = value.trim();
    let lower = value.to_ascii_lowercase();
    let digits = |s: &str, max: usize| {
        !s.is_empty() && s.len() <= max && s.bytes().all(|b| b.is_ascii_digit())
    };
    let one_of = |options: &[&str]| options.contains(&lower.as_str()).then(|| lower.clone());
    match name {
        "align" => one_of(&[
            "left",
            "right",
            "center",
            "justify",
            "top",
            "middle",
            "bottom",
            "baseline",
            "absmiddle",
            "absbottom",
            "texttop",
        ]),
        "valign" => one_of(&["top", "middle", "bottom", "baseline"]),
        "dir" => one_of(&["ltr", "rtl", "auto"]),
        "width" | "height" => {
            let number = lower
                .strip_suffix("px")
                .or_else(|| lower.strip_suffix('%'))
                .unwrap_or(&lower);
            let (whole, fraction) = number.split_once('.').unwrap_or((number, "0"));
            (digits(whole, 5) && digits(fraction, 3)).then(|| lower.clone())
        }
        "border" | "cellpadding" | "cellspacing" => {
            digits(lower.strip_suffix("px").unwrap_or(&lower), 4).then(|| lower.clone())
        }
        "colspan" | "rowspan" => digits(&lower, 4).then(|| lower.clone()),
        "bgcolor" | "color" => crate::colors::legacy_color(value).map(|_| value.to_owned()),
        "face" => (value.len() <= 200
            && !value.is_empty()
            && value
                .chars()
                .all(|c| c.is_alphanumeric() || matches!(c, ' ' | ',' | '-' | '_' | '\'')))
        .then(|| value.to_owned()),
        "size" => {
            let number = lower
                .strip_prefix('+')
                .or_else(|| lower.strip_prefix('-'))
                .unwrap_or(&lower);
            (number.len() == 1 && ('1'..='7').contains(&number.chars().next()?))
                .then(|| lower.clone())
        }
        "role" => (!lower.is_empty()
            && lower.len() <= 30
            && lower.bytes().all(|b| b.is_ascii_lowercase()))
        .then(|| lower.clone()),
        "nowrap" => Some(String::new()),
        "title" | "alt" => Some(
            value
                .chars()
                .filter(|c| !c.is_control())
                .take(MAX_TEXT_ATTRIBUTE_CHARS)
                .collect(),
        ),
        _ => None,
    }
}

// ---------------------------------------------------------------------------------------------
// Writing

/// One child of an element, as the printer groups them.
enum Item<'n> {
    /// Text and inline elements, side by side.
    Run(&'n [usize]),
    /// A block element.
    Block(usize),
}

/// A piece of a run after white space was settled.
enum Piece {
    Text(String),
    Element(usize),
}

struct Printer<'a> {
    nodes: &'a [Node],
    out: String,
}

impl<'a> Printer<'a> {
    fn print(nodes: &'a [Node]) -> String {
        let mut printer = Self {
            nodes,
            out: String::new(),
        };
        let children = nodes
            .first()
            .map_or(&[][..], |root| root.children.as_slice());
        let items = printer.items(children);
        for item in &items {
            match item {
                Item::Run(run) => {
                    let pieces = printer.pieces(run, true, true);
                    if pieces.is_empty() {
                        continue;
                    }
                    printer.pieces_out(&pieces, 0, 0);
                    printer.out.push('\n');
                }
                Item::Block(index) => {
                    printer.element(*index, 0, 1);
                    printer.out.push('\n');
                }
            }
        }
        printer.out
    }

    fn node(&self, index: usize) -> Option<&'a Node> {
        self.nodes.get(index)
    }

    fn is_block(&self, index: usize) -> bool {
        matches!(
            self.node(index).map(|n| &n.kind),
            Some(Kind::Element { block: true, .. })
        )
    }

    fn is_br(&self, index: usize) -> bool {
        matches!(
            self.node(index).map(|n| &n.kind),
            Some(Kind::Element { tag: "br", .. })
        )
    }

    /// Children grouped into runs of inline content and single blocks.
    fn items<'c>(&self, children: &'c [usize]) -> Vec<Item<'c>> {
        let mut items = Vec::new();
        let mut start = 0;
        for (i, child) in children.iter().enumerate() {
            if self.is_block(*child) {
                if start < i {
                    items.push(Item::Run(&children[start..i]));
                }
                items.push(Item::Block(*child));
                start = i + 1;
            }
        }
        if start < children.len() {
            items.push(Item::Run(&children[start..]));
        }
        items
    }

    /// The pieces of a run: white space collapsed, removed around `<br>` and, as asked, at the
    /// start and the end (where a browser does not show it); empty text dropped.
    fn pieces(&self, run: &[usize], trim_start: bool, trim_end: bool) -> Vec<Piece> {
        let mut pieces: Vec<Piece> = run
            .iter()
            .map(|index| match self.node(*index).map(|n| &n.kind) {
                Some(Kind::Text(text)) => Piece::Text(collapse(text)),
                _ => Piece::Element(*index),
            })
            .collect();
        for i in 0..pieces.len() {
            let br = matches!(pieces.get(i), Some(Piece::Element(e)) if self.is_br(*e));
            if !br {
                continue;
            }
            if let Some(Piece::Text(text)) = i.checked_sub(1).and_then(|p| pieces.get_mut(p)) {
                let trimmed = text.trim_end_matches(' ').len();
                text.truncate(trimmed);
            }
            if let Some(Piece::Text(text)) = pieces.get_mut(i + 1) {
                *text = text.trim_start_matches(' ').to_owned();
            }
        }
        if trim_start && let Some(Piece::Text(text)) = pieces.first_mut() {
            *text = text.trim_start_matches(' ').to_owned();
        }
        if trim_end && let Some(Piece::Text(text)) = pieces.last_mut() {
            let trimmed = text.trim_end_matches(' ').len();
            text.truncate(trimmed);
        }
        pieces.retain(|piece| !matches!(piece, Piece::Text(text) if text.is_empty()));
        pieces
    }

    /// Writes pieces; after a `<br>` the next piece starts a new line, indented by `line`
    /// levels (a run on lines of its own goes on at its own level, the content of an element
    /// that starts on the tag's line one level deeper than the tag).
    fn pieces_out(&mut self, pieces: &[Piece], indent: usize, line: usize) {
        let mut after_br = false;
        for piece in pieces {
            if after_br {
                self.out.push('\n');
                push_indent(&mut self.out, line);
            }
            match piece {
                Piece::Text(text) => {
                    escape_text(text, &mut self.out, false);
                    after_br = false;
                }
                Piece::Element(index) => {
                    self.element(*index, indent, line);
                    after_br = self.is_br(*index);
                }
            }
        }
    }

    /// Writes element `index` from the current position; its own lines are indented by
    /// `indent` levels, lines after a `<br>` in an inline element by `line` (the run's).
    fn element(&mut self, index: usize, indent: usize, line: usize) {
        let Some(node) = self.node(index) else {
            return;
        };
        let Kind::Element {
            tag,
            attrs,
            block,
            verbatim,
        } = &node.kind
        else {
            return;
        };
        open_tag(tag, attrs, &mut self.out);
        if VOID.contains(tag) {
            return;
        }
        if *verbatim {
            self.verbatim_children(node, tag);
        } else if node.children.iter().any(|c| self.is_block(*c)) {
            self.block_children(&node.children, *block, indent);
        } else {
            let pieces = self.pieces(&node.children, *block, *block);
            let line = if *block { indent + 1 } else { line };
            self.pieces_out(&pieces, indent, line);
        }
        close_tag(tag, &mut self.out);
    }

    /// Children with blocks among them: each block and each run on lines of their own. In an
    /// inline element (a link around a table) a run at its start or end stays on the line of the
    /// tag, where a space would show.
    fn block_children(&mut self, children: &[usize], block: bool, indent: usize) {
        let items = self.items(children);
        let count = items.len();
        let mut last_was_run = false;
        let mut first = true;
        for (k, item) in items.iter().enumerate() {
            match item {
                Item::Run(run) => {
                    let pieces = self.pieces(run, block || k > 0, block || k + 1 < count);
                    if pieces.is_empty() {
                        continue;
                    }
                    if !(first && !block) {
                        self.out.push('\n');
                        push_indent(&mut self.out, indent + 1);
                    }
                    self.pieces_out(&pieces, indent + 1, indent + 1);
                    last_was_run = true;
                }
                Item::Block(child) => {
                    self.out.push('\n');
                    push_indent(&mut self.out, indent + 1);
                    self.element(*child, indent + 1, indent + 2);
                    last_was_run = false;
                }
            }
            first = false;
        }
        if block || !last_was_run {
            self.out.push('\n');
            push_indent(&mut self.out, indent);
        }
    }

    /// Preformatted content, as it is. The parser drops a line break right after `<pre>`; one
    /// is added so a leading empty line survives.
    fn verbatim_children(&mut self, node: &Node, tag: &str) {
        if tag == "pre"
            && let Some(Kind::Text(text)) = node
                .children
                .first()
                .and_then(|c| self.node(*c))
                .map(|n| &n.kind)
            && text.starts_with('\n')
        {
            self.out.push('\n');
        }
        for child in &node.children {
            match self.node(*child).map(|n| &n.kind) {
                Some(Kind::Text(text)) => escape_text(text, &mut self.out, true),
                Some(Kind::Element { .. }) => self.verbatim_element(*child),
                _ => {}
            }
        }
    }

    fn verbatim_element(&mut self, index: usize) {
        let Some(node) = self.node(index) else {
            return;
        };
        let Kind::Element { tag, attrs, .. } = &node.kind else {
            return;
        };
        open_tag(tag, attrs, &mut self.out);
        if VOID.contains(tag) {
            return;
        }
        self.verbatim_children(node, tag);
        close_tag(tag, &mut self.out);
    }
}

/// Runs of ASCII white space as one space (not non-breaking spaces).
fn collapse(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut space = false;
    for c in text.chars() {
        if matches!(c, ' ' | '\t' | '\n' | '\r' | '\u{c}') {
            space = true;
            continue;
        }
        if space {
            out.push(' ');
            space = false;
        }
        out.push(c);
    }
    if space {
        out.push(' ');
    }
    out
}

fn push_indent(out: &mut String, indent: usize) {
    for _ in 0..indent.min(MAX_INDENT) {
        out.push_str("  ");
    }
}

fn open_tag(tag: &str, attrs: &[(&'static str, String)], out: &mut String) {
    out.push('<');
    out.push_str(tag);
    for (name, value) in attrs {
        out.push(' ');
        out.push_str(name);
        if *name == "nowrap" {
            continue;
        }
        out.push_str("=\"");
        escape_attribute(value, out);
        out.push('"');
    }
    out.push('>');
}

fn close_tag(tag: &str, out: &mut String) {
    out.push_str("</");
    out.push_str(tag);
    out.push('>');
}

/// Text content: `&`, `<`, `>` escaped, non-breaking spaces as `&nbsp;`, control characters
/// dropped (line breaks and tabs kept in preformatted content).
fn escape_text(text: &str, out: &mut String, verbatim: bool) {
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '\u{a0}' => out.push_str("&nbsp;"),
            '\n' | '\t' if verbatim => out.push(c),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
}

fn escape_attribute(value: &str, out: &mut String) {
    for c in value.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '"' => out.push_str("&quot;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '\u{a0}' => out.push_str("&nbsp;"),
            c if c.is_control() => {}
            c => out.push(c),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const PNG: &str = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==";

    /// Keeps `cid:` images, removes every other.
    fn keep_cid(_: usize, src: &str) -> SignatureImageChoice {
        match signature_image_source(src) {
            SignatureImageSource::ContentId(id) => SignatureImageChoice::ContentId(id),
            _ => SignatureImageChoice::Remove,
        }
    }

    fn clean(source: &str) -> (HtmlSignature, HtmlSignatureNotes) {
        let (signature, notes) = clean_html_signature(source, &mut keep_cid).expect("cleaned");
        let (again, again_notes) =
            clean_html_signature(&signature.html, &mut keep_cid).expect("cleaned again");
        assert_eq!(again, signature, "not idempotent for {source:?}");
        assert_eq!(
            again_notes,
            HtmlSignatureNotes::default(),
            "{}",
            signature.html
        );
        (signature, notes)
    }

    /// The shape of a signature generator's output (nested tables, inline CSS, logo and icons
    /// from a CDN, `class` everywhere); names and addresses invented.
    const GENERATOR: &str = r##"<table cellpadding="0" cellspacing="0" class="sc-gPEVay eQYmiW" style="vertical-align: -webkit-baseline-middle; font-size: medium; font-family: Arial;"><tbody><tr><td><table cellpadding="0" cellspacing="0" class="sc-gPEVay eQYmiW" style="vertical-align: -webkit-baseline-middle; font-size: medium; font-family: Arial;"><tbody><tr><td style="vertical-align: top;"><table cellpadding="0" cellspacing="0"><tbody><tr><td class="sc-TOsTZ kjYrri" style="text-align: center;"><img src="https://cdn.example.net/logo.png" role="presentation" width="130" class="sc-cHGsZl bHiaRe" style="max-width: 128px; display: block;"></td></tr><tr><td height="30"></td></tr><tr><td style="text-align: center;"><table cellpadding="0" cellspacing="0" style="display: inline-block;"><tbody><tr style="text-align: center;"><td><a href="https://www.linkedin.example/company/x" color="#6A78D1" class="sc-hzDkRC kpsoyz" style="display: inline-block; padding: 0px; background-color: rgb(106, 120, 209);"><img src="https://cdn.example.net/icons/linkedin.png" alt="linkedin" color="#6A78D1" height="24" class="sc-bRBYWo ccSRck" style="background-color: rgb(106, 120, 209); max-width: 135px; display: block;"></a></td><td width="5"><div></div></td></tr></tbody></table></td></tr></tbody></table></td><td width="46"><div></div></td><td style="padding: 0px; vertical-align: middle;"><h3 color="#000000" class="sc-fBuWsC eeihxG" style="margin: 0px; font-size: 18px; color: rgb(0, 0, 0);"><span>Alex</span><span>&nbsp;</span><span>Example</span></h3><p color="#000000" font-size="medium" class="sc-fMiknA bxZCMx" style="margin: 0px; color: rgb(0, 0, 0); font-size: 14px; line-height: 22px;"><span>Head of Things</span></p><table cellpadding="0" cellspacing="0" class="sc-gPEVay eQYmiW" style="vertical-align: -webkit-baseline-middle; font-size: medium; font-family: Arial; width: 100%;"><tbody><tr><td height="30"></td></tr><tr><td color="#F2547D" direction="horizontal" height="1" class="sc-jhAzac hmXDXQ" style="width: 100%; border-bottom: 1px solid rgb(242, 84, 125); border-left: none; display: block;"></td></tr><tr><td height="30"></td></tr></tbody></table><table cellpadding="0" cellspacing="0" class="sc-gPEVay eQYmiW" style="vertical-align: -webkit-baseline-middle; font-size: medium; font-family: Arial;"><tbody><tr height="25" style="vertical-align: middle;"><td width="30" style="vertical-align: middle;"><table cellpadding="0" cellspacing="0"><tbody><tr><td style="vertical-align: bottom;"><span color="#F2547D" width="11" class="sc-jlyJG bbyJzT" style="display: block; background-color: rgb(242, 84, 125);"><img src="https://cdn.example.net/icons/phone.png" color="#F2547D" width="13" class="sc-iRbamj blSEcj" style="display: block; background-color: rgb(242, 84, 125);"></span></td></tr></tbody></table></td><td style="padding: 0px; color: rgb(0, 0, 0);"><a href="tel:+41 44 000 00 00" color="#000000" class="sc-gipzik iyhjGb" style="text-decoration: none; color: rgb(0, 0, 0); font-size: 12px;"><span>+41 44 000 00 00</span></a></td></tr><tr height="25" style="vertical-align: middle;"><td width="30" style="vertical-align: middle;"></td><td style="padding: 0px;"><a href="mailto:alex@example.com" color="#000000" class="sc-gipzik iyhjGb" style="text-decoration: none; color: rgb(0, 0, 0); font-size: 12px;"><span>alex@example.com</span></a></td></tr></tbody></table></td></tr></tbody></table></td></tr></tbody></table>"##;

    /// The shape of a signature saved from Outlook (Word HTML: `MsoNormal`, `o:p`, `mso-*`).
    const OUTLOOK: &str = r##"<html xmlns:o="urn:schemas-microsoft-com:office:office"><head><meta name=Generator content="Microsoft Word 15"><style><!-- p.MsoNormal {margin:0cm; font-size:11.0pt;} --></style></head><body lang=DE-CH link="#0563C1" vlink="#954F72" style='word-wrap:break-word'><div class=WordSection1><p class=MsoNormal><b><span style='font-size:10.0pt;font-family:"Segoe UI",sans-serif;color:#1F3864;mso-fareast-language:DE-CH'>Alex Example<o:p></o:p></span></b></p><p class=MsoNormal><span style='font-size:9.0pt;font-family:"Segoe UI",sans-serif;color:#595959;mso-fareast-language:DE-CH'>Example Ltd · Somestreet 1 · 8000 Zurich<o:p></o:p></span></p><p class=MsoNormal><span style='font-size:9.0pt;font-family:"Segoe UI",sans-serif;color:#595959'><a href="https://example.com/"><span style='color:#0563C1'>example.com</span></a><o:p></o:p></span></p></div></body></html>"##;

    /// The shape of a Gmail signature (`gmail_signature`, `font` with `color` and `face`).
    const GMAIL: &str = r##"<div dir="ltr" class="gmail_signature" data-smartmail="gmail_signature"><div dir="ltr"><div><font color="#888888" face="arial, sans-serif">Alex Example</font></div><div><font color="#888888" face="arial, sans-serif"><a href="https://example.com" target="_blank">example.com</a></font></div></div></div>"##;

    #[test]
    fn generator_signatures_keep_their_layout() {
        let (signature, notes) = clean(GENERATOR);
        let html = &signature.html;
        assert!(html.starts_with("<table cellpadding=\"0\" cellspacing=\"0\" style=\"vertical-align:-webkit-baseline-middle; font-size:medium; font-family:Arial;\">\n  <tbody>\n    <tr>\n"), "{html}");
        assert!(html.contains("<h3 style=\"margin:0px; font-size:18px; color:rgb(0, 0, 0);\"><span>Alex</span><span>&nbsp;</span><span>Example</span></h3>"), "{html}");
        assert!(html.contains("<a href=\"tel:+41 44 000 00 00\" style=\"text-decoration:none; color:rgb(0, 0, 0); font-size:12px;\"><span>+41 44 000 00 00</span></a>"), "{html}");
        assert!(
            html.contains("<a href=\"mailto:alex@example.com\""),
            "{html}"
        );
        assert!(
            html.contains("border-bottom:1px solid rgb(242, 84, 125);"),
            "{html}"
        );
        assert!(!html.contains("class="), "{html}");
        assert!(!html.contains("https://cdn"), "{html}");
        assert!(signature.has_colors);
        assert!(notes.removed_attributes.contains(&"class".to_owned()));
        assert!(notes.removed_attributes.contains(&"color".to_owned()));
        assert!(notes.removed_attributes.contains(&"direction".to_owned()));
        assert!(notes.removed_elements.is_empty(), "{notes:?}");
        // Tables read row by row.
        assert!(
            signature.text.contains("Alex Example"),
            "{}",
            signature.text
        );
        assert!(
            signature.text.contains("Head of Things"),
            "{}",
            signature.text
        );
        assert!(
            signature.text.contains("+41 44 000 00 00"),
            "{}",
            signature.text
        );

        let (signature, notes) = clean(OUTLOOK);
        let html = &signature.html;
        assert_eq!(
            html,
            "<div>\n  <p><b><span style=\"font-size:10.0pt; font-family:'Segoe UI',sans-serif; color:#1F3864;\">Alex Example</span></b></p>\n  <p><span style=\"font-size:9.0pt; font-family:'Segoe UI',sans-serif; color:#595959;\">Example Ltd · Somestreet 1 · 8000 Zurich</span></p>\n  <p><span style=\"font-size:9.0pt; font-family:'Segoe UI',sans-serif; color:#595959;\"><a href=\"https://example.com/\"><span style=\"color:#0563C1;\">example.com</span></a></span></p>\n</div>\n"
        );
        assert_eq!(notes.removed_elements, ["meta", "style", "o:p"]);
        assert_eq!(notes.removed_styles, ["mso-fareast-language"]);
        assert!(notes.removed_attributes.contains(&"lang".to_owned()));
        assert!(notes.removed_attributes.contains(&"class".to_owned()));

        let (signature, _) = clean(GMAIL);
        assert_eq!(
            signature.html,
            "<div dir=\"ltr\">\n  <div dir=\"ltr\">\n    <div><font color=\"#888888\" face=\"arial, sans-serif\">Alex Example</font></div>\n    <div><font color=\"#888888\" face=\"arial, sans-serif\"><a href=\"https://example.com/\">example.com</a></font></div>\n  </div>\n</div>\n"
        );
        assert_eq!(
            signature.text,
            "Alex Example\nexample.com <https://example.com/>"
        );
        assert!(signature.has_colors);
    }

    #[test]
    fn hostile_html_does_not_survive() {
        let hostile = [
            "<script>alert(1)</script>Alex",
            "<img src=x onerror=alert(1)>Alex",
            "<p onclick=\"alert(1)\" onmouseover=x>Alex</p>",
            "<a href=\"javascript:alert(1)\">Alex</a>",
            "<a href=\" JaVaScRiPt:alert(1)\">Alex</a>",
            "<a href=\"data:text/html,<script>alert(1)</script>\">Alex</a>",
            "<a href=\"vbscript:x\">Alex</a>",
            "<a href=\"/relative\">Alex</a>",
            "<p style=\"background:url(https://tracker.example/p.gif)\">Alex</p>",
            "<p style=\"background-image:url(x)\">Alex</p>",
            "<p style=\"width:expression(alert(1))\">Alex</p>",
            "<p style=\"color:red;behavior:url(x.htc);-moz-binding:url(x.xml#y)\">Alex</p>",
            "<p style=\"position:fixed;top:0;left:0;content:'x';filter:blur(1px)\">Alex</p>",
            "<p style=\"\\75 rl(x)\">Alex</p>",
            "<p style=\"color:\\72 ed\">Alex</p>",
            "<p style=\"font-family:'</style><script>alert(1)</script>'\">Alex</p>",
            "<p style=\"@import 'x'; color:red\">Alex</p>",
            "<p style=\"display:none\">hidden</p>Alex",
            "<style>p{color:red}</style><p class=\"x\" id=\"y\">Alex</p>",
            "<form action=\"https://evil.example\"><input name=p><button>Go</button></form>Alex",
            "<svg><script>alert(1)</script><a xlink:href=\"javascript:x\">x</a></svg>Alex",
            "<math><mtext><img src=x onerror=alert(1)></mtext></math>Alex",
            "<iframe src=\"https://evil.example\"></iframe><object data=x></object><embed src=x>Alex",
            "<video src=x></video><audio src=x></audio><canvas></canvas>Alex",
            "<template><img src=x onerror=alert(1)></template><noscript><img src=x></noscript>Alex",
            "<base href=\"https://evil.example/\"><link rel=stylesheet href=x><meta http-equiv=refresh content=\"0;url=x\">Alex",
            "<img src=\"https://tracker.example/p.gif\" srcset=\"x 1x\">Alex",
            "<img src=\"data:image/svg+xml,<svg onload=alert(1)>\">Alex",
            "<td background=\"https://x.example/bg.png\" data-x=\"1\">Alex",
            "<a href=\"https://example.com\" target=\"_blank\" rel=\"opener\" ping=\"https://x\">Alex</a>",
        ];
        for source in hostile {
            let (signature, _) = clean(source);
            let html = signature.html.to_ascii_lowercase();
            for bad in [
                "<script",
                "onerror",
                "onclick",
                "onmouseover",
                "javascript:",
                "vbscript:",
                "data:",
                "url(",
                "expression",
                "behavior",
                "binding",
                "position",
                "content:",
                "filter",
                "<style",
                "class=",
                "id=",
                "<form",
                "<input",
                "<button",
                "<svg",
                "<math",
                "<iframe",
                "<object",
                "<embed",
                "<video",
                "<audio",
                "<canvas",
                "<template",
                "<noscript",
                "<base",
                "<link",
                "<meta",
                "srcset",
                "background=",
                "data-x",
                "target=",
                "rel=",
                "ping=",
                "https://tracker",
                "https://evil",
                "display:none",
                "hidden",
                "@import",
                "relative",
                "<img",
            ] {
                assert!(!html.contains(bad), "{bad} in {html} (from {source})");
            }
            assert!(
                signature.text.contains("Alex"),
                "{source}: {}",
                signature.text
            );
        }
        let (signature, notes) = clean("<a href=\"javascript:alert(1)\">Alex</a>");
        assert_eq!(signature.html, "Alex\n");
        assert_eq!(notes.removed_links, 1);
        let (signature, notes) =
            clean("<p style=\"color:red;behavior:url(x.htc);background:url(x)\">Alex</p>");
        assert_eq!(signature.html, "<p style=\"color:red;\">Alex</p>\n");
        assert_eq!(notes.removed_styles, ["behavior", "background"]);
        let (signature, _) = clean("<p style=\"font-family:'A&quot;B<c>'\">Alex</p>");
        assert_eq!(
            signature.html,
            "<p style=\"font-family:'A\\22 B\\3c c\\3e ';\">Alex</p>\n"
        );
    }

    #[test]
    fn deep_nesting_is_refused_or_flattened() {
        let deep = "<div>".repeat(5000) + "Alex";
        assert_eq!(
            clean_html_signature(&deep, &mut keep_cid),
            Err(SnippetError::TooComplex)
        );
        let nested = "<div>".repeat(500) + "Alex" + &"</div>".repeat(500);
        let (signature, _) = clean(&nested);
        assert_eq!(signature.html.matches("<div>").count(), MAX_DEPTH);
        assert!(
            signature
                .html
                .lines()
                .all(|line| line.len() < 2 * MAX_INDENT + 40)
        );
        let huge = "x".repeat(MAX_SNIPPET_INPUT_BYTES + 1);
        assert!(matches!(
            clean_html_signature(&huge, &mut keep_cid),
            Err(SnippetError::TooLarge { max, .. }) if max == MAX_SNIPPET_INPUT_BYTES
        ));
        let large = format!("<p>{}</p>", "x ".repeat(25_000));
        assert!(matches!(
            clean_html_signature(&large, &mut keep_cid),
            Err(SnippetError::TooLarge { max, .. }) if max == 48 * 1024
        ));
    }

    #[test]
    fn output_is_formatted_without_changing_what_shows() {
        let (signature, _) = clean(
            "<table><tr><td>\n   Alex   <b>Example</b> |\n<a href='tel:+41440000000'>+41 44</a>\n<br>\n  Line two  </td><td><img src='cid:logo@example.com' width=80></td></tr></table><p>  a <i> b </i> c  </p><pre>\n\n  keep   this\n   as is</pre><p style='white-space:pre'>x   y</p>",
        );
        assert_eq!(
            signature.html,
            "<table>\n  <tbody>\n    <tr>\n      <td>Alex <b>Example</b> | <a href=\"tel:+41440000000\">+41 44</a><br>\n        Line two</td>\n      <td><img src=\"cid:logo@example.com\" width=\"80\"></td>\n    </tr>\n  </tbody>\n</table>\n<p>a <i> b </i> c</p>\n<pre>\n\n  keep   this\n   as is</pre>\n<p style=\"white-space:pre;\">x   y</p>\n"
        );
        assert_eq!(
            signature.text,
            "Alex Example | +41 44\nLine two\n\na b c\n\n  keep   this\n   as is\n\nx y"
        );
        // An inline element around blocks keeps the text at its edges on the tag's line.
        let (signature, _) = clean("<a href=\"https://example.com\">Visit <div>us</div> today</a>");
        assert_eq!(
            signature.html,
            "<a href=\"https://example.com/\">Visit\n  <div>us</div>\n  today</a>\n"
        );
    }

    #[test]
    fn a_separator_line_at_the_start_is_not_in_the_text() {
        let (signature, _) = clean("<div>--&nbsp;</div><div>Alex Example</div>");
        assert_eq!(signature.text, "Alex Example");
        let (signature, _) = clean("<p>-- <br>Alex</p>");
        assert_eq!(signature.text, "Alex");
    }

    #[test]
    fn colours_are_noticed() {
        for (source, colors) in [
            ("<p>Alex</p>", false),
            ("<p style=\"font-size:12px\">Alex</p>", false),
            ("<p style=\"color:#333\">Alex</p>", true),
            ("<p style=\"background:#eee\">Alex</p>", true),
            (
                "<table bgcolor=\"#eeeeee\"><tr><td>Alex</td></tr></table>",
                true,
            ),
            ("<font color=\"red\">Alex</font>", true),
            ("<font face=\"Arial\">Alex</font>", false),
        ] {
            assert_eq!(clean(source).0.has_colors, colors, "{source}");
        }
        let (signature, _) = clean("<p style=\"background:#eee\">Alex</p>");
        assert_eq!(
            signature.html,
            "<p style=\"background-color:#eee;\">Alex</p>\n"
        );
    }

    #[test]
    fn image_sources_are_read() {
        assert_eq!(
            signature_image_source(" cid:logo@example.com "),
            SignatureImageSource::ContentId("logo@example.com".into())
        );
        assert_eq!(
            signature_image_source("cid:logo"),
            SignatureImageSource::Unsupported
        );
        assert!(matches!(
            signature_image_source(PNG),
            SignatureImageSource::Data {
                kind: ImageType::Png,
                ..
            }
        ));
        // The bytes decide, not the declared type; SVG is never an image here.
        assert!(matches!(
            signature_image_source(&PNG.replace("image/png", "image/gif")),
            SignatureImageSource::Data {
                kind: ImageType::Png,
                ..
            }
        ));
        assert_eq!(
            signature_image_source("data:image/svg+xml;base64,PHN2Zz4="),
            SignatureImageSource::Unsupported
        );
        assert_eq!(
            signature_image_source("data:image/png;base64,!!!"),
            SignatureImageSource::Unsupported
        );
        assert_eq!(
            signature_image_source("HTTPS://CDN.Example.NET/logo.png?x=1"),
            SignatureImageSource::Remote("https://cdn.example.net/logo.png?x=1".into())
        );
        assert_eq!(
            signature_image_source("//cdn.example.net/logo.png"),
            SignatureImageSource::Remote("https://cdn.example.net/logo.png".into())
        );
        for other in [
            "javascript:x",
            "file:///etc/passwd",
            "logo.png",
            "/logo.png",
            "ftp://x/y",
            "",
        ] {
            assert_eq!(
                signature_image_source(other),
                SignatureImageSource::Unsupported,
                "{other}"
            );
        }
        assert_eq!(signature_image_label(PNG), "data:image/png");
        assert_eq!(
            signature_image_label("https://x.example/a.png"),
            "https://x.example/a.png"
        );
        assert_eq!(signature_image_label(&"a".repeat(500)).chars().count(), 200);
    }

    #[test]
    fn the_caller_decides_about_every_image() {
        let source = format!(
            "<img src=\"https://cdn.example.net/a.png\" alt=\"Logo\" width=\"120\" border=\"0\" onload=x><img src=\"{PNG}\"><img src=\"cid:own@signature\"><img src=\"cid:other@signature\"><img>"
        );
        let mut seen = Vec::new();
        let mut choose = |index: usize, src: &str| {
            seen.push((index, signature_image_label(src)));
            match index {
                1 => SignatureImageChoice::PreviewRemote(src.to_owned()),
                2 => SignatureImageChoice::ContentId("data1@signature".into()),
                3 => SignatureImageChoice::ContentId("own@signature".into()),
                4 => SignatureImageChoice::ContentId("not a content id".into()),
                _ => SignatureImageChoice::Remove,
            }
        };
        let (signature, notes) = clean_html_signature(&source, &mut choose).expect("cleaned");
        assert_eq!(
            seen,
            [
                (1, "https://cdn.example.net/a.png".to_owned()),
                (2, "data:image/png".to_owned()),
                (3, "cid:own@signature".to_owned()),
                (4, "cid:other@signature".to_owned()),
                (5, String::new()),
            ]
        );
        assert_eq!(
            signature.html,
            "<img src=\"https://cdn.example.net/a.png\" alt=\"Logo\" width=\"120\" border=\"0\"><img src=\"cid:data1@signature\"><img src=\"cid:own@signature\">\n"
        );
        assert_eq!(notes.removed_attributes, ["onload"]);
        assert_eq!(
            html_signature_content_ids(&signature.html),
            ["data1@signature", "own@signature"]
        );
    }
}
