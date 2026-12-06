//! Stage 28 (decision 0096): HTML signatures from source.
//!
//! - **Saving** ([`AppCore::save_html_signature`]) cleans the source with the allowlist of HTML
//!   signatures (`mail_content::clean_html_signature`) in two passes. The first lists the
//!   images; each is decided: `cid:` of the signature's own pictures stays, a `data:` picture
//!   (PNG, JPEG, GIF, WebP, recognised from the bytes) becomes one of its own pictures without
//!   any network, a picture in the network is fetched once with the rules of external images
//!   (`crate::reading::remote`) only when the user agreed (`embedRemoteImages`), encoded again
//!   like every mail image (C-4) and kept as its own picture. Everything else is removed and
//!   named in the report. The second pass writes the HTML with the decisions, so the stored
//!   signature holds no address in the network. Limits: [`MAX_SIGNATURE_IMAGES`] pictures, each
//!   at most [`MAX_HTML_SIGNATURE_IMAGE_BYTES`], together [`MAX_SIGNATURE_IMAGES_BYTES`]; a
//!   `data:` picture over a limit refuses the save with its name, size and limit
//!   (`signature_image_refused`), one from the network is removed and named. Nothing is made
//!   smaller.
//! - **Preview** ([`AppCore::preview_html_signature`]): the same cleaning without saving or
//!   network; `data:` pictures shown from memory, pictures in the network as empty boxes and
//!   listed with their hosts for the question before saving; rendered by the reading pipeline
//!   like a mail.
//! - **Showing** a stored signature of either kind ([`AppCore::render_signature`]) for the
//!   composer, as it is sent.
//! - **A file** the user picked (`.html`/`.htm`, at most [`MAX_SIGNATURE_HTML_FILE_BYTES`]) is
//!   read as text ([`AppCore::read_signature_html_file`]); the path comes from the system dialog
//!   of the shell, never from the page.

use std::path::PathBuf;

use mail_content::{
    HtmlSignature, HtmlSignatureNotes, ImageType, InlineImages, SignatureImageChoice,
    SignatureImageSource, SnippetError, clean_html_signature, html_signature_content_ids,
    html_signature_document, signature_image_label, signature_image_source,
};
use mail_model::{
    CoreError, CoreEvent, HtmlSignatureInput, HtmlSignaturePreview, HtmlSignatureReport,
    MAX_HTML_SIGNATURE_IMAGE_BYTES, MAX_SIGNATURE_HTML_FILE_BYTES, MAX_SIGNATURE_IMAGES,
    MAX_SIGNATURE_IMAGES_BYTES, MailScheme, RenderedSignature, SavedHtmlSignature, SignatureError,
    SignatureId, SignatureImageNote, SignatureImageProblem, SignatureKind, UploadId,
};
use mail_store::{SignatureRow, StoredSignature, StoredSignatureImage};
use serde_json::{Value, json};

use super::snippets::{
    IMAGE_TYPES, base64_decode, base64_encode, clean_name, new_content_id, shown_images,
    signature_info, signature_parts,
};
use crate::AppCore;
use crate::core::Connector;
use crate::reading::remote::FetchFailure;

/// Largest picture fetched from the network for an HTML signature. Encoding it again may make
/// it smaller, so more than [`MAX_HTML_SIGNATURE_IMAGE_BYTES`] is fetched; what is kept is
/// checked against the limits.
const MAX_FETCHED_IMAGE_BYTES: usize = 1024 * 1024;

/// Largest total fetched for one signature.
const MAX_FETCHED_TOTAL_BYTES: usize = 4 * 1024 * 1024;

/// Largest content of a sync record (`docs/SYNC.md`, kind `signature`): a signature that would
/// not fit is refused, so it syncs like every other.
const MAX_RECORD_BYTES: usize = 256 * 1024;

/// One `<img>` of the source as the first pass found it.
struct SourceImage {
    /// From 1, in document order (as `clean_html_signature` counts them).
    index: usize,
    /// The address for people (a URL, `cid:…`, the type of a `data:` picture).
    label: String,
    source: SignatureImageSource,
}

/// The images of `source`, without cleaning anything into the result.
fn source_images(source: &str) -> Result<Vec<SourceImage>, SignatureError> {
    let mut found = Vec::new();
    clean_html_signature(source, &mut |index, src| {
        found.push(SourceImage {
            index,
            label: signature_image_label(src),
            source: signature_image_source(src),
        });
        SignatureImageChoice::Remove
    })
    .map_err(snippet_error)?;
    Ok(found)
}

fn snippet_error(err: SnippetError) -> SignatureError {
    match err {
        SnippetError::TooLarge { bytes, max } => SignatureError::TooLarge {
            bytes: u64::try_from(bytes).unwrap_or(u64::MAX),
            limit: u64::try_from(max).unwrap_or(u64::MAX),
        },
        SnippetError::TooComplex => SignatureError::TooComplex,
    }
}

fn to_u32(n: u64) -> u32 {
    u32::try_from(n).unwrap_or(u32::MAX)
}

fn byte_len(bytes: &[u8]) -> u64 {
    u64::try_from(bytes.len()).unwrap_or(u64::MAX)
}

fn stored_bytes(image: &StoredSignatureImage) -> u64 {
    u64::try_from(image.data_base64.len() / 4 * 3).unwrap_or(u64::MAX)
}

/// What is left of the limits of a signature's pictures.
#[derive(Debug, Clone, Copy)]
struct Budget {
    count: usize,
    bytes: u64,
}

impl Budget {
    /// Whether one more picture of `size` bytes fits.
    fn check(&self, size: u64) -> Result<(), SignatureImageProblem> {
        let per_image = u64::from(MAX_HTML_SIGNATURE_IMAGE_BYTES);
        if size > per_image {
            return Err(SignatureImageProblem::TooLarge {
                size: to_u32(size),
                limit: MAX_HTML_SIGNATURE_IMAGE_BYTES,
            });
        }
        if self.count >= MAX_SIGNATURE_IMAGES {
            return Err(SignatureImageProblem::TooMany {
                limit: to_u32(MAX_SIGNATURE_IMAGES as u64),
            });
        }
        let left = MAX_SIGNATURE_IMAGES_BYTES.saturating_sub(self.bytes);
        if size > left {
            return Err(SignatureImageProblem::TooLarge {
                size: to_u32(size),
                limit: to_u32(left),
            });
        }
        Ok(())
    }

    fn take(&mut self, size: u64) {
        self.count += 1;
        self.bytes = self.bytes.saturating_add(size);
    }
}

/// The decisions about the images of a source.
#[derive(Default)]
struct Plan {
    /// Per image (by its index): what it becomes; absent ones are removed.
    choices: std::collections::HashMap<usize, SignatureImageChoice>,
    notes: Vec<SignatureImageNote>,
    /// New pictures of the signature (from `data:` URLs and from the network).
    new_images: Vec<StoredSignatureImage>,
    /// Pictures in the network to fetch: URL and the images that show it.
    remote: Vec<(String, Vec<usize>)>,
    budget: Option<Budget>,
    /// The bytes of each new picture, to tell repeated `data:` URLs apart.
    new_bytes: Vec<Vec<u8>>,
}

impl Plan {
    fn note(&mut self, index: usize, label: &str, problem: SignatureImageProblem) {
        self.notes.push(SignatureImageNote {
            index: u32::try_from(index).unwrap_or(u32::MAX),
            source: label.to_owned(),
            problem,
        });
    }

    fn budget(&mut self) -> &mut Budget {
        self.budget.get_or_insert(Budget { count: 0, bytes: 0 })
    }

    /// A new picture of the signature (or the one with the same bytes).
    fn add_image(&mut self, bytes: Vec<u8>, kind: ImageType, file_name: String) -> String {
        if let Some(position) = self.new_bytes.iter().position(|b| *b == bytes)
            && let Some(image) = self.new_images.get(position)
        {
            return image.content_id.clone();
        }
        let size = byte_len(&bytes);
        self.budget().take(size);
        let content_id = new_content_id();
        self.new_images.push(StoredSignatureImage {
            id: String::new(),
            content_id: content_id.clone(),
            file_name,
            mime: kind.mime().to_owned(),
            data_base64: base64_encode(&bytes),
        });
        self.new_bytes.push(bytes);
        content_id
    }

    fn has_bytes(&self, bytes: &[u8]) -> bool {
        self.new_bytes.iter().any(|b| b == bytes)
    }
}

/// A file name for a picture: the URL's last part, else `image<index>.<type>`.
fn image_file_name(index: usize, url: Option<&str>, kind: ImageType) -> String {
    let extension = match kind {
        ImageType::Png => "png",
        ImageType::Jpeg => "jpg",
        ImageType::Gif => "gif",
        ImageType::Webp => "webp",
    };
    let fallback = format!("image{index}.{extension}");
    let from_url = url
        .and_then(|u| url::Url::parse(u).ok())
        .and_then(|u| {
            u.path_segments()
                .and_then(|mut segments| segments.next_back().map(str::to_owned))
        })
        .filter(|name| !name.trim().is_empty());
    match from_url {
        Some(name) => mail_content::sanitize_filename(&name),
        None => fallback,
    }
}

/// Decides about every image of `found` (see the module docs). `own`: the signature's pictures
/// so far. Refuses a `data:` picture over a limit; in a preview (`refuse` false) it is removed
/// with a note instead.
fn plan_images(
    found: &[SourceImage],
    own: &[StoredSignatureImage],
    embed_remote: bool,
    refuse: bool,
) -> Result<Plan, SignatureError> {
    let mut plan = Plan::default();
    // The own pictures the source shows count against the limits first.
    let mut kept_own: Vec<&StoredSignatureImage> = Vec::new();
    for image in found {
        if let SignatureImageSource::ContentId(id) = &image.source
            && let Some(own) = own.iter().find(|o| o.content_id == *id)
            && !kept_own.iter().any(|k| k.content_id == own.content_id)
        {
            kept_own.push(own);
        }
    }
    for own in &kept_own {
        plan.budget().take(stored_bytes(own));
    }
    for image in found {
        match &image.source {
            SignatureImageSource::ContentId(id) => {
                if kept_own.iter().any(|k| k.content_id == *id) {
                    plan.choices
                        .insert(image.index, SignatureImageChoice::ContentId(id.clone()));
                } else {
                    plan.note(image.index, &image.label, SignatureImageProblem::NotOwn);
                }
            }
            SignatureImageSource::Data { kind, bytes } => {
                if !IMAGE_TYPES.contains(kind) {
                    plan.note(
                        image.index,
                        &image.label,
                        SignatureImageProblem::Unsupported,
                    );
                    continue;
                }
                if !plan.has_bytes(bytes) {
                    let size = byte_len(bytes);
                    if let Err(problem) = plan.budget().check(size) {
                        if refuse {
                            return Err(match problem {
                                SignatureImageProblem::TooMany { limit } => {
                                    SignatureError::TooManyImages {
                                        count: to_u32((MAX_SIGNATURE_IMAGES + 1) as u64),
                                        limit,
                                    }
                                }
                                SignatureImageProblem::TooLarge { limit, .. } => {
                                    SignatureError::ImageTooLarge {
                                        name: format!("{} ({})", image.index, image.label),
                                        size,
                                        limit: u64::from(limit),
                                    }
                                }
                                _ => SignatureError::TooComplex,
                            });
                        }
                        plan.note(image.index, &image.label, problem);
                        continue;
                    }
                }
                let name = image_file_name(image.index, None, *kind);
                let id = plan.add_image(bytes.clone(), *kind, name);
                plan.choices
                    .insert(image.index, SignatureImageChoice::ContentId(id));
            }
            SignatureImageSource::Remote(url) => {
                if !embed_remote {
                    plan.note(image.index, &image.label, SignatureImageProblem::Declined);
                    continue;
                }
                match plan.remote.iter_mut().find(|(u, _)| u == url) {
                    Some((_, indices)) => indices.push(image.index),
                    None => plan.remote.push((url.clone(), vec![image.index])),
                }
            }
            SignatureImageSource::Unsupported => {
                plan.note(
                    image.index,
                    &image.label,
                    SignatureImageProblem::Unsupported,
                );
            }
        }
    }
    Ok(plan)
}

/// Stage 28: the hosts of the pictures in the network an HTML signature's source shows, each
/// once, in order (for the preview of a Thunderbird takeover); empty when it cannot be read.
pub(crate) fn remote_hosts(source: &str) -> Vec<String> {
    let mut hosts: Vec<String> = Vec::new();
    for image in source_images(source).unwrap_or_default() {
        if let SignatureImageSource::Remote(url) = image.source
            && let Some(host) = url::Url::parse(&url)
                .ok()
                .and_then(|u| u.host_str().map(str::to_owned))
            && !hosts.contains(&host)
        {
            hosts.push(host);
        }
    }
    hosts
}

/// The data of a `data:` URL the re-encoder wrote.
fn data_url_bytes(url: &str) -> Option<Vec<u8>> {
    let (_, data) = url.split_once(";base64,")?;
    base64_decode(data)
}

/// A cleaned signature and the report of a save or preview.
fn report_of(
    notes: HtmlSignatureNotes,
    mut images: Vec<SignatureImageNote>,
    has_colors: bool,
) -> HtmlSignatureReport {
    images.sort_by_key(|n| n.index);
    HtmlSignatureReport {
        removed_elements: notes.removed_elements,
        removed_attributes: notes.removed_attributes,
        removed_styles: notes.removed_styles,
        removed_links: u32::try_from(notes.removed_links).unwrap_or(u32::MAX),
        images,
        has_colors,
    }
}

/// The content of the signature's sync record, as `mail-store` writes it, to check its size.
fn record_size(name: &str, signature: &HtmlSignature, images: &[StoredSignatureImage]) -> usize {
    let images: Vec<Value> = images
        .iter()
        .map(|i| {
            json!({
                "id": i.id, "contentId": i.content_id, "fileName": i.file_name,
                "mime": i.mime, "dataBase64": i.data_base64,
            })
        })
        .collect();
    let value = json!({
        "name": name, "text": signature.text, "html": signature.html,
        "images": images, "kind": SignatureKind::Html.as_str(),
    });
    serde_json::to_vec(&value).map_or(usize::MAX, |bytes| bytes.len())
}

async fn blocking<T: Send + 'static>(
    f: impl FnOnce() -> T + Send + 'static,
) -> Result<T, CoreError> {
    tokio::task::spawn_blocking(f)
        .await
        .map_err(|err| CoreError::Internal(format!("HTML signature task failed: {err}")))
}

/// Cleans `source` with the decided `choices` (second pass).
async fn clean_with(
    source: String,
    choices: std::collections::HashMap<usize, SignatureImageChoice>,
) -> Result<(HtmlSignature, HtmlSignatureNotes), CoreError> {
    blocking(move || {
        clean_html_signature(&source, &mut |index, _| {
            choices
                .get(&index)
                .cloned()
                .unwrap_or(SignatureImageChoice::Remove)
        })
        .map_err(snippet_error)
    })
    .await?
    .map_err(CoreError::from)
}

/// The own pictures a stored signature shows, for the reading pipeline.
fn inline_of(stored: &StoredSignature, shown: &[String]) -> InlineImages {
    let mut inline = InlineImages::new();
    for image in &stored.images {
        if shown.contains(&image.content_id)
            && let Some(bytes) = base64_decode(&image.data_base64)
        {
            inline.insert(&image.content_id, bytes.into());
        }
    }
    inline
}

impl<C: Connector> AppCore<C> {
    /// Stage 28: creates (`id` null) or changes an HTML signature (see the module docs). A
    /// signature of the editor with this id becomes an HTML signature and keeps the pictures
    /// the source shows. Refused with `signature_too_large` (the source, the cleaned HTML, or
    /// all of it for a sync record) or `signature_image_refused` (a `data:` picture over a
    /// limit); nothing is saved then.
    pub async fn save_html_signature(
        &self,
        input: HtmlSignatureInput,
    ) -> Result<SavedHtmlSignature, CoreError> {
        let name = clean_name(&input.name, "signature")?;
        let existing = match &input.id {
            Some(id) => Some(self.require_signature(id).await?),
            None => None,
        };
        let own: Vec<StoredSignatureImage> = existing
            .as_ref()
            .map(|s| s.images.clone())
            .unwrap_or_default();
        let source = input.source;
        let first = source.clone();
        let found = blocking(move || source_images(&first)).await??;
        let mut plan = plan_images(&found, &own, input.embed_remote_images, true)?;
        if !plan.remote.is_empty() {
            self.embed_remote_images(&mut plan).await?;
        }
        let (signature, notes) = clean_with(source, std::mem::take(&mut plan.choices)).await?;

        // The pictures it shows: its own ones, then the new ones, numbered on.
        let shown = html_signature_content_ids(&signature.html);
        let mut next = own
            .iter()
            .filter_map(|image| image.id.parse::<u64>().ok())
            .max()
            .unwrap_or(0);
        let mut images: Vec<StoredSignatureImage> = own
            .into_iter()
            .filter(|image| shown.contains(&image.content_id))
            .collect();
        for mut image in std::mem::take(&mut plan.new_images) {
            if shown.contains(&image.content_id) {
                next += 1;
                image.id = next.to_string();
                images.push(image);
            }
        }
        let size = record_size(&name, &signature, &images);
        if size > MAX_RECORD_BYTES {
            return Err(SignatureError::TooLarge {
                bytes: u64::try_from(size).unwrap_or(u64::MAX),
                limit: u64::try_from(MAX_RECORD_BYTES).unwrap_or(u64::MAX),
            }
            .into());
        }
        let has_colors = signature.has_colors;
        let id = input
            .id
            .unwrap_or_else(|| SignatureId::from_random(uuid::Uuid::new_v4().as_u128()));
        let stored = self
            .snippet_store()?
            .put_signature(SignatureRow {
                id,
                name,
                kind: SignatureKind::Html,
                html: Some(signature.html),
                text: signature.text,
                images,
            })
            .await?;
        self.emit_event(CoreEvent::SignaturesChanged);
        tracing::info!(
            images = stored.images.len(),
            removed_images = plan.notes.len(),
            "HTML signature saved"
        );
        Ok(SavedHtmlSignature {
            signature: signature_info(&stored),
            report: report_of(notes, plan.notes, has_colors),
        })
    }

    /// Fetches the plan's pictures in the network, encodes them again and adds those that fit;
    /// the others get a note.
    async fn embed_remote_images(&self, plan: &mut Plan) -> Result<(), CoreError> {
        let reading = self.reading_ref()?;
        let urls: Vec<String> = plan.remote.iter().map(|(url, _)| url.clone()).collect();
        let mut fetched = reading
            .fetch_signature_images(urls, MAX_FETCHED_IMAGE_BYTES, MAX_FETCHED_TOTAL_BYTES)
            .await;
        let arrived: Vec<(String, mail_content::ImageBytes)> = plan
            .remote
            .iter()
            .filter_map(|(url, _)| match fetched.get(url) {
                Some(Ok(bytes)) if mail_content::sniff_image(bytes).is_some() => {
                    Some((url.clone(), bytes.clone()))
                }
                _ => None,
            })
            .collect();
        let reencoded = reading
            .editor_images(arrived.iter().map(|(_, bytes)| bytes.clone()).collect())
            .await;
        let mut ready: std::collections::HashMap<String, Vec<u8>> =
            std::collections::HashMap::new();
        let mut too_large: std::collections::HashMap<String, u64> =
            std::collections::HashMap::new();
        for ((url, original), data_url) in arrived.into_iter().zip(reencoded) {
            let again = data_url.as_deref().and_then(data_url_bytes);
            let per_image = u64::from(MAX_HTML_SIGNATURE_IMAGE_BYTES);
            let original_fits = byte_len(&original) <= per_image
                && mail_content::sniff_image(&original).is_some_and(|k| IMAGE_TYPES.contains(&k));
            match again {
                // Encoded again (C-4), as the reading pane would show it.
                Some(bytes) if byte_len(&bytes) <= per_image => {
                    ready.insert(url, bytes);
                }
                // Larger once encoded again: the picture as it came, like an uploaded one.
                _ if original_fits => {
                    ready.insert(url, original.to_vec());
                }
                Some(bytes) => {
                    too_large.insert(url, byte_len(&bytes).min(byte_len(&original)));
                }
                None => {}
            }
        }
        let remote = std::mem::take(&mut plan.remote);
        for (url, indices) in remote {
            let label = signature_image_label(&url);
            let problem = if let Some(bytes) = ready.remove(&url) {
                let size = byte_len(&bytes);
                match plan.budget().check(size) {
                    Ok(()) => {
                        let kind = mail_content::sniff_image(&bytes).unwrap_or(ImageType::Png);
                        let first = indices.first().copied().unwrap_or(0);
                        let name = image_file_name(first, Some(&url), kind);
                        let id = plan.add_image(bytes, kind, name);
                        for index in indices {
                            plan.choices
                                .insert(index, SignatureImageChoice::ContentId(id.clone()));
                        }
                        continue;
                    }
                    Err(problem) => problem,
                }
            } else if let Some(size) = too_large.get(&url) {
                SignatureImageProblem::TooLarge {
                    size: to_u32(*size),
                    limit: MAX_HTML_SIGNATURE_IMAGE_BYTES,
                }
            } else {
                match fetched.remove(&url) {
                    Some(Err(FetchFailure::TooLarge(Some(size)))) => {
                        SignatureImageProblem::TooLarge {
                            size: to_u32(size),
                            limit: MAX_HTML_SIGNATURE_IMAGE_BYTES,
                        }
                    }
                    _ => SignatureImageProblem::Unreachable,
                }
            };
            for index in indices {
                plan.note(index, &label, problem.clone());
            }
        }
        Ok(())
    }

    /// Stage 28: the live preview of an HTML signature's source (see the module docs). `id`:
    /// the signature being edited, whose own pictures the source may show. Saves nothing and
    /// loads nothing from the network.
    pub async fn preview_html_signature(
        &self,
        id: Option<SignatureId>,
        source: String,
        scheme: MailScheme,
    ) -> Result<HtmlSignaturePreview, CoreError> {
        let own: Vec<StoredSignatureImage> = match &id {
            Some(id) => self.require_signature(id).await?.images,
            None => Vec::new(),
        };
        let first = source.clone();
        let found = blocking(move || source_images(&first)).await??;
        let mut plan = plan_images(&found, &own, true, false)?;
        // Pictures in the network stay as they are, shown as empty boxes (never fetched).
        let mut remote_images: Vec<String> = Vec::new();
        let mut remote_hosts: Vec<String> = Vec::new();
        for (url, indices) in std::mem::take(&mut plan.remote) {
            if let Some(host) = url::Url::parse(&url)
                .ok()
                .and_then(|u| u.host_str().map(str::to_owned))
                && !remote_hosts.contains(&host)
            {
                remote_hosts.push(host);
            }
            for index in indices {
                plan.choices
                    .insert(index, SignatureImageChoice::PreviewRemote(url.clone()));
            }
            remote_images.push(url);
        }
        let (signature, notes) = clean_with(source, std::mem::take(&mut plan.choices)).await?;
        let shown = html_signature_content_ids(&signature.html);
        let mut inline = InlineImages::new();
        for image in own.iter().chain(plan.new_images.iter()) {
            if shown.contains(&image.content_id)
                && let Some(bytes) = base64_decode(&image.data_base64)
            {
                inline.insert(&image.content_id, bytes.into());
            }
        }
        let has_colors = signature.has_colors;
        let document = html_signature_document(&signature);
        let (srcdoc, colors) = self
            .reading_ref()?
            .render_local_html(document, inline, scheme)
            .await?;
        Ok(HtmlSignaturePreview {
            srcdoc,
            colors,
            report: report_of(notes, plan.notes, has_colors),
            remote_images,
            remote_hosts,
        })
    }

    /// Stage 28: a stored signature (either kind) as the message shows it, for the composer:
    /// framed and rendered like a mail, its pictures encoded again (C-4).
    pub async fn render_signature(
        &self,
        id: SignatureId,
        scheme: MailScheme,
    ) -> Result<RenderedSignature, CoreError> {
        let stored = self.require_signature(&id).await?;
        let signature = signature_parts(&stored);
        let shown = shown_images(&signature);
        let document = match signature.kind {
            SignatureKind::Editor => mail_content::mail_html(&signature.html),
            SignatureKind::Html => {
                let html = signature.html.clone();
                let cleaned = blocking(move || {
                    clean_html_signature(&html, &mut |_, src| match signature_image_source(src) {
                        SignatureImageSource::ContentId(id) => SignatureImageChoice::ContentId(id),
                        _ => SignatureImageChoice::Remove,
                    })
                })
                .await?;
                let cleaned =
                    cleaned
                        .map(|(cleaned, _)| cleaned)
                        .unwrap_or_else(|_| HtmlSignature {
                            html: String::new(),
                            text: signature.text.clone(),
                            has_colors: false,
                        });
                html_signature_document(&cleaned)
            }
        };
        let (srcdoc, colors) = self
            .reading_ref()?
            .render_local_html(document, inline_of(&stored, &shown), scheme)
            .await?;
        Ok(RenderedSignature { srcdoc, colors })
    }

    /// Stage 28: the text of an `.html`/`.htm` file the user picked in the system dialog (the
    /// shell passes the path, never the page), at most [`MAX_SIGNATURE_HTML_FILE_BYTES`]:
    /// UTF-8, UTF-16 with a BOM, else Latin-1. `signature_too_large` for a larger file,
    /// `signature_file_unreadable` for one that is missing, a folder or not text.
    pub async fn read_signature_html_file(&self, path: PathBuf) -> Result<String, CoreError> {
        blocking(move || read_html_file(&path)).await?
    }

    /// Stage 28: the text of an `.html`/`.htm` file dropped on the HTML signature editor (handed
    /// over as bytes, decision 0082), read like [`Self::read_signature_html_file`]. Exactly one
    /// upload; it is used up either way and nothing is saved.
    pub async fn read_uploaded_signature_html(
        &self,
        upload: UploadId,
    ) -> Result<String, CoreError> {
        let taken = self.compose_ref()?.take_uploads(&[upload])?;
        let Some(path) = taken.files().into_iter().next().map(|file| file.path) else {
            return Err(SignatureError::FileUnreadable("no file".to_owned()).into());
        };
        let text = blocking(move || read_html_file(&path)).await?;
        drop(taken);
        text
    }
}

fn read_html_file(path: &std::path::Path) -> Result<String, CoreError> {
    use std::io::Read;
    let limit = u64::from(MAX_SIGNATURE_HTML_FILE_BYTES);
    let unreadable = |err: std::io::Error| SignatureError::FileUnreadable(err.kind().to_string());
    let file = std::fs::File::open(path).map_err(unreadable)?;
    let meta = file.metadata().map_err(unreadable)?;
    if !meta.is_file() {
        return Err(SignatureError::FileUnreadable("not a file".to_owned()).into());
    }
    if meta.len() > limit {
        return Err(SignatureError::FileTooLarge {
            size: meta.len(),
            limit,
        }
        .into());
    }
    let mut bytes = Vec::new();
    file.take(limit + 1)
        .read_to_end(&mut bytes)
        .map_err(unreadable)?;
    if byte_len(&bytes) > limit {
        return Err(SignatureError::FileTooLarge {
            size: byte_len(&bytes),
            limit,
        }
        .into());
    }
    mail_content::signature_file_text(&bytes)
        .ok_or_else(|| SignatureError::FileUnreadable("not a text file".to_owned()).into())
}
