// Stage 28 (decision 0096): HTML signatures from source. Settings → Writing → Signatures with the
// switch "Simple" / "HTML", the source field, importing and dropping an HTML file, the live
// preview in the mail frame (light and dark), what cleaning removes, the question before images
// from the web are embedded, typed errors; the composer's frame; the Thunderbird takeover's
// checkbox; the settings search. Through the real app against the fake core.
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createI18n } from "../src/i18n";
import { resolveIndex, searchSettings } from "../src/features/settings/search/searchSettings";
import { HTML_SIGNATURE_PREVIEW_DELAY_MS } from "../src/features/snippets/HtmlSignatureSource";
import type { HtmlSignatureInput, SignatureInput, TakeoverPreview } from "../src/services/ipc";
import { useComposerStore } from "../src/stores/composer";
import { useUiStore } from "../src/stores/ui";
import { makeDraft, makeIdentity } from "./support/compose";
import { ipcError, makeAccount, makeMessages, mockCore, standardMailboxes, type Failure } from "./support/core";
import { dragFilesOver, dropFiles, fileTransfer } from "./support/fileDrop";
import { renderApp } from "./support/render";
import { makeSignature, type SnippetsFakeOptions } from "./support/snippets";

const ADA = makeAccount({ writesEnabled: true });
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  // ProseMirror measures the selection; jsdom has no layout.
  const rects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  Range.prototype.getClientRects = rects;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  (Text.prototype as unknown as { getClientRects: () => DOMRectList }).getClientRects = rects;
});

afterEach(() => {
  const doc = document as unknown as Record<string, unknown>;
  delete doc["elementFromPoint"];
  delete (Range.prototype as unknown as Record<string, unknown>)["getClientRects"];
  delete (Range.prototype as unknown as Record<string, unknown>)["getBoundingClientRect"];
  delete (Text.prototype as unknown as Record<string, unknown>)["getClientRects"];
});

interface SetupOptions {
  snippets?: SnippetsFakeOptions;
  failures?: Partial<Record<string, Failure>>;
}

async function openWriting({ snippets = {}, failures }: SetupOptions = {}) {
  const core = mockCore({
    accounts: [ADA],
    mailboxes: standardMailboxes(),
    messages: { 1: makeMessages(2) },
    compose: { identities: { [ADA.id]: [makeIdentity({ id: 1, accountId: ADA.id, email: ADA.email, name: "Ada" })] } },
    snippets,
    ...(failures && { failures }),
  });
  const rendered = renderApp();
  await screen.findByRole("button", { name: "New message" });
  act(() => {
    useUiStore.getState().showSettings("compose");
  });
  await screen.findByRole("heading", { name: "Signatures" });
  return { core, ...rendered };
}

const htmlSaves = (core: ReturnType<typeof mockCore>) => core.callsOf("save_html_signature").map((c) => c["signature"] as HtmlSignatureInput);
const editorSaves = (core: ReturnType<typeof mockCore>) => core.callsOf("save_signature").map((c) => c["signature"] as SignatureInput);
const previews = (core: ReturnType<typeof mockCore>) => core.callsOf("preview_html_signature");
const sourceField = (editor: HTMLElement) => within(editor).getByLabelText<HTMLTextAreaElement>("HTML source");

/** A new signature named `name`, switched to HTML. */
async function newHtmlSignature(user: ReturnType<typeof renderApp>["user"], name = "Company") {
  await user.click(await screen.findByRole("button", { name: "New signature" }));
  const editor = await screen.findByTestId("signature-editor");
  await user.type(within(editor).getByLabelText("Name"), name);
  await user.click(within(editor).getByRole("radio", { name: "HTML" }));
  await within(editor).findByLabelText("HTML source");
  return editor;
}

function typeSource(editor: HTMLElement, source: string) {
  fireEvent.change(sourceField(editor), { target: { value: source } });
}

async function seriousFindings(): Promise<string[]> {
  const results = await axe.run(document.body, { resultTypes: ["violations"], iframes: false, rules: { "color-contrast": { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

describe("HTML signatures in the settings", () => {
  it("switches a new signature to HTML: the editor's HTML becomes the source, shown in the frame", async () => {
    const { core, user } = await openWriting();
    await user.click(await screen.findByRole("button", { name: "New signature" }));
    const editor = await screen.findByTestId("signature-editor");
    const simple = within(editor).getByRole("radio", { name: "Simple" });
    expect(simple.getAttribute("aria-checked")).toBe("true");
    const body = await within(editor).findByRole("textbox", { name: "Signature" });
    await user.click(body);
    await user.type(body, "Ada Lovelace");
    await user.click(within(editor).getByRole("radio", { name: "HTML" }));
    const field = await within(editor).findByLabelText<HTMLTextAreaElement>("HTML source");
    expect(field.value).toContain("Ada Lovelace");
    expect(field.className).toContain("font-mono");
    // The editor is gone; the preview comes from the core, in the mail frame's sandbox.
    expect(within(editor).queryByRole("textbox", { name: "Signature" })).toBeNull();
    const frame = await within(editor).findByTestId("signature-html-frame");
    expect(frame.getAttribute("sandbox")).toBe("allow-same-origin");
    expect(frame.getAttribute("title")).toBe("Preview of the signature");
    expect(frame.getAttribute("tabindex")).toBe("-1");
    expect(frame.getAttribute("srcdoc")).toContain("Ada Lovelace");
    expect(previews(core).at(-1)).toMatchObject({ signatureId: null, scheme: "light" });
    // No HTML of the signature reaches the page itself.
    expect(editor.querySelector("[data-testid='signature-html'] p strong")).toBeNull();
    expect(await seriousFindings()).toEqual([]);
  });

  it("previews the source 300 ms after the last change, light or as adapted in dark mode", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    const before = previews(core).length;
    typeSource(editor, "<p>A</p>");
    typeSource(editor, "<p>Ad</p>");
    typeSource(editor, "<table><tr><td style=\"color:#0a66c2\">Ada</td></tr></table>");
    // Nothing yet: the preview waits for a pause.
    expect(previews(core)).toHaveLength(before);
    await waitFor(() => {
      expect(previews(core).at(-1)?.["source"]).toBe("<table><tr><td style=\"color:#0a66c2\">Ada</td></tr></table>");
    });
    const asked = previews(core).slice(before).map((call) => call["source"]);
    expect(asked).not.toContain("<p>A</p>");
    expect(asked).not.toContain("<p>Ad</p>");
    const frame = await within(editor).findByTestId("signature-html-frame");
    await waitFor(() => {
      expect(frame.getAttribute("srcdoc")).toContain("<table>");
    });
    expect(frame.getAttribute("data-colors")).toBe("original");
    expect((await within(editor).findByTestId("signature-html-colors")).textContent).toContain("colours of its own");
    // "How it may look in dark mode".
    const dark = within(editor).getByRole("button", { name: "How it may look in dark mode" });
    expect(dark.getAttribute("aria-pressed")).toBe("false");
    await user.click(dark);
    expect(dark.getAttribute("aria-pressed")).toBe("true");
    await waitFor(() => {
      expect(previews(core).at(-1)).toMatchObject({ scheme: "dark" });
    });
    await waitFor(() => {
      expect(within(editor).getByTestId("signature-html-frame").getAttribute("data-colors")).toBe("adapted");
    });
    expect(HTML_SIGNATURE_PREVIEW_DELAY_MS).toBe(300);
  });

  it("says what cleaning removes, readable", async () => {
    const { user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(
      editor,
      '<script>alert(1)</script><p class="x" onclick="evil()" style="position:absolute;color:red">Ada</p><a href="javascript:evil()">Click</a><img src="file:///logo.png" alt="">',
    );
    const report = await within(editor).findByTestId("signature-html-report");
    expect(report.textContent).toContain("Cleaning removes");
    expect(report.textContent).toContain("Elements: script");
    expect(report.textContent).toContain("Attributes: class, onclick");
    expect(report.textContent).toContain("CSS properties: position");
    expect(report.textContent).toContain("1 link with an address that is not http, https, mailto or tel (its text stays)");
    expect(report.textContent).toContain("Image 1 (file:///logo.png): not a PNG, JPEG, GIF or WebP image");
    // Shown live, not announced on every key.
    expect(report.getAttribute("role")).toBeNull();
  });

  it("asks before images from the web are embedded, names the hosts, and embeds on “Embed”", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(
      editor,
      '<table><tr><td><img src="https://cdn.example.com/logo.png" alt="Logo"></td><td><img src="https://unreachable.example.org/badge.png" alt=""></td></tr></table>',
    );
    // The preview already names them.
    expect((await within(editor).findByTestId("signature-html-remote")).textContent).toBe(
      "Loads 2 images from the web (cdn.example.com, unreachable.example.org). Saving asks whether to fetch them once and embed them.",
    );
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    const dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Embed the images from the web?")).toBeTruthy();
    expect(dialog.textContent).toContain(
      "This signature loads 2 images from the web: cdn.example.com, unreachable.example.org. Fetch them once and embed them in the signature?",
    );
    // The focus starts on the harmless choice.
    expect(document.activeElement).toBe(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(htmlSaves(core)).toEqual([]);
    await user.click(within(dialog).getByRole("button", { name: "Embed" }));
    await waitFor(() => {
      expect(htmlSaves(core)).toHaveLength(1);
    });
    expect(htmlSaves(core)[0]).toMatchObject({ id: null, name: "Company", embedRemoteImages: true });
    // The field shows what is stored: own images as cid:, no address on the web.
    await waitFor(() => {
      expect(sourceField(editor).value).toContain('src="cid:html1@vicemail.test"');
    });
    expect(sourceField(editor).value).not.toContain("https://");
    // What did not arrive is named, and announced.
    const report = await within(editor).findByTestId("signature-html-report");
    expect(report.getAttribute("role")).toBe("status");
    expect(report.textContent).toContain("Cleaning removed");
    expect(report.textContent).toContain("Image 2 (https://unreachable.example.org/badge.png): could not be fetched");
    expect(await within(editor).findByText("Saved")).toBeTruthy();
    // Listed with its kind.
    const list = await screen.findByTestId("signature-list");
    expect(within(list).getByText("Company")).toBeTruthy();
    expect(within(list).getByTestId("signature-item-html").textContent).toBe("HTML");
    expect(core.snippets.signatures[0]).toMatchObject({ kind: "html" });
  });

  it("removes images from the web on “Remove them”, and saves nothing on “Cancel”", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(editor, '<p>Ada</p><img src="https://cdn.example.com/logo.png" alt="Logo">');
    await within(editor).findByTestId("signature-html-remote");
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    let dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(htmlSaves(core)).toEqual([]);
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Remove them" }));
    await waitFor(() => {
      expect(htmlSaves(core)).toEqual([{ id: null, name: "Company", source: '<p>Ada</p><img src="https://cdn.example.com/logo.png" alt="Logo">', embedRemoteImages: false }]);
    });
    const report = await within(editor).findByTestId("signature-html-report");
    expect(report.textContent).toContain("Image 1 (https://cdn.example.com/logo.png): from the web, not fetched");
    await waitFor(() => {
      expect(sourceField(editor).value).toBe("<p>Ada</p>");
    });
    // Without images from the web, saving asks nothing.
    typeSource(editor, "<p>Ada L.</p>");
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(htmlSaves(core)).toHaveLength(2);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(htmlSaves(core)[1]).toMatchObject({ id: "sig-1", embedRemoteImages: false });
  });

  it("embeds data: images without asking", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(editor, `<table><tr><td><img src="${PNG}" alt="Logo"></td><td style="color:#1f3864">Ada</td></tr></table>`);
    await waitFor(() => {
      expect(within(editor).getByTestId("signature-html-frame").getAttribute("srcdoc")).toContain("data:image/png");
    });
    expect(within(editor).queryByTestId("signature-html-remote")).toBeNull();
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(htmlSaves(core)).toHaveLength(1);
    });
    expect(screen.queryByRole("alertdialog")).toBeNull();
    await waitFor(() => {
      expect(sourceField(editor).value).toContain("cid:html1@vicemail.test");
    });
    expect(within(editor).queryByTestId("signature-html-report")).toBeNull();
  });

  it("shows refused signatures and images with their reason", async () => {
    const { user } = await openWriting({ snippets: { htmlImageTooLargeAt: 20 } });
    const editor = await newHtmlSignature(user);
    typeSource(editor, `<img src="${PNG}" alt="">`);
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    const error = await within(editor).findByTestId("signature-error");
    expect(error.getAttribute("data-error-code")).toBe("signature_image_refused");
    expect(error.textContent).toContain("The signature could not be saved.");
    expect(error.textContent).toContain("An image of the signature is too large, or there are too many.");
    expect(error.textContent).toContain("image 1 is too large");
  });

  it("shows a signature that is too large as such", async () => {
    const { user } = await openWriting({ failures: { save_html_signature: ipcError("signature_too_large", "the signature has 60000 bytes, at most 49152") } });
    const editor = await newHtmlSignature(user);
    typeSource(editor, "<p>Ada</p>");
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    const error = await within(editor).findByTestId("signature-error");
    expect(error.textContent).toContain("The signature is too large.");
    expect(error.textContent).toContain("at most 48 KB of HTML");
  });

  it("shows a preview the core cannot make in place", async () => {
    const { user } = await openWriting({ failures: { preview_html_signature: ipcError("signature_too_large") } });
    const editor = await newHtmlSignature(user);
    typeSource(editor, "<p>Ada</p>");
    const error = await within(editor).findByTestId("signature-html-preview-error");
    expect(error.textContent).toContain("The preview could not be shown.");
    expect(error.textContent).toContain("The signature is too large.");
  });

  it("imports an HTML file from the system dialog, and leaves the source alone when cancelled", async () => {
    const file = '<table><tr><td style="color:#0a66c2">From the file</td></tr></table>';
    const { core, user } = await openWriting({ snippets: { pickedHtmlFile: file } });
    const editor = await newHtmlSignature(user);
    typeSource(editor, "<p>Typed</p>");
    await user.click(within(editor).getByRole("button", { name: "Import HTML file…" }));
    await waitFor(() => {
      expect(sourceField(editor).value).toBe(file);
    });
    expect(core.callsOf("pick_signature_html_file")).toHaveLength(1);
    // Nothing is saved by importing.
    expect(htmlSaves(core)).toEqual([]);
  });

  it("keeps the source when the dialog is cancelled and shows an unreadable file", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(editor, "<p>Typed</p>");
    await user.click(within(editor).getByRole("button", { name: "Import HTML file…" }));
    await waitFor(() => {
      expect(core.callsOf("pick_signature_html_file")).toHaveLength(1);
    });
    expect(sourceField(editor).value).toBe("<p>Typed</p>");
    expect(within(editor).queryByTestId("signature-error")).toBeNull();
  });

  it("shows a file the core cannot read", async () => {
    const { user } = await openWriting({ failures: { pick_signature_html_file: ipcError("signature_file_unreadable", "not a text file") } });
    const editor = await newHtmlSignature(user);
    await user.click(within(editor).getByRole("button", { name: "Import HTML file…" }));
    const error = await within(editor).findByTestId("signature-error");
    expect(error.textContent).toContain("The HTML file could not be imported.");
    expect(error.textContent).toContain("The HTML file could not be read.");
  });

  it("an .html file dropped on the window fills the source; the core reads it", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    const text = '<table><tr><td>Dropped – ünïcode</td></tr></table>';
    const transfer = fileTransfer([new File([text], "signature.html", { type: "text/html" })]);
    dragFilesOver(editor, transfer);
    expect((await within(editor).findByTestId("signature-drop-hint")).textContent).toBe("Drop the HTML file to fill the source.");
    expect(dropFiles(editor, transfer)).toBe(true);
    await waitFor(() => {
      expect(sourceField(editor).value).toBe(text);
    });
    expect(core.callsOf("begin_file_upload")).toEqual([{ name: "signature.html", size: new TextEncoder().encode(text).length }]);
    expect(core.callsOf("read_uploaded_signature_html")).toEqual([{ upload: "upload-1" }]);
    // Not an image of the signature, and nothing saved.
    expect(core.callsOf("add_uploaded_signature_images")).toEqual([]);
    expect(htmlSaves(core)).toEqual([]);
  });

  it("refuses other files dropped on the HTML signature", async () => {
    const { core, user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(editor, "<p>Typed</p>");
    const transfer = fileTransfer([new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], "logo.png", { type: "image/png" })]);
    dragFilesOver(editor, transfer);
    expect(dropFiles(editor, transfer)).toBe(true);
    expect((await within(editor).findByTestId("signature-drop-refused")).textContent).toContain("Only an .html or .htm file can be dropped here.");
    expect(core.callsOf("begin_file_upload")).toEqual([]);
    expect(sourceField(editor).value).toBe("<p>Typed</p>");
  });

  it("edits a stored HTML signature as source and goes back to the simple editor only after asking", async () => {
    const stored = makeSignature({ kind: "html", html: '<table>\n  <tr>\n    <td style="color:#0a66c2">Ada</td>\n  </tr>\n</table>', text: "Ada" });
    const { core, user } = await openWriting({ snippets: { signatures: [stored] } });
    expect(within(await screen.findByTestId("signature-list")).getByTestId("signature-item-html")).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Edit signature Work" }));
    const editor = await screen.findByTestId("signature-editor");
    expect(within(editor).getByRole("radio", { name: "HTML" }).getAttribute("aria-checked")).toBe("true");
    expect(sourceField(editor).value).toBe(stored.html);
    // Its own images may show: the preview names the signature.
    await waitFor(() => {
      expect(previews(core).at(-1)).toMatchObject({ signatureId: "sig-1", source: stored.html });
    });
    await user.click(within(editor).getByRole("radio", { name: "Simple" }));
    let dialog = await screen.findByRole("alertdialog");
    expect(within(dialog).getByText("Switch to the simple editor?")).toBeTruthy();
    expect(dialog.textContent).toContain("Layout, colours, fonts and tables of the HTML signature are lost once you save.");
    await user.click(within(dialog).getByRole("button", { name: "Keep HTML" }));
    expect(within(editor).getByRole("radio", { name: "HTML" }).getAttribute("aria-checked")).toBe("true");
    expect(sourceField(editor).value).toBe(stored.html);
    await user.click(within(editor).getByRole("radio", { name: "Simple" }));
    dialog = await screen.findByRole("alertdialog");
    await user.click(within(dialog).getByRole("button", { name: "Switch to simple" }));
    const body = await within(editor).findByRole("textbox", { name: "Signature" });
    expect(body.textContent).toContain("Ada");
    expect(within(editor).queryByLabelText("HTML source")).toBeNull();
    // Saving stores a simple signature (the core converts it).
    await user.click(within(editor).getByRole("button", { name: "Save" }));
    await waitFor(() => {
      expect(editorSaves(core)).toHaveLength(1);
    });
    expect(editorSaves(core)[0]).toMatchObject({ id: "sig-1", name: "Work" });
    expect(editorSaves(core)[0]?.html).toContain("Ada");
    expect(htmlSaves(core)).toEqual([]);
    expect(core.snippets.signatures[0]).toMatchObject({ kind: "editor" });
  });

  it("switching back to HTML without a change gives the source back unchanged", async () => {
    const stored = makeSignature({ kind: "html", html: '<table><tr><td style="color:#0a66c2">Ada</td></tr></table>', text: "Ada" });
    const { user } = await openWriting({ snippets: { signatures: [stored] } });
    await user.click(await screen.findByRole("button", { name: "Edit signature Work" }));
    const editor = await screen.findByTestId("signature-editor");
    await user.click(within(editor).getByRole("radio", { name: "Simple" }));
    await user.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Switch to simple" }));
    await within(editor).findByRole("textbox", { name: "Signature" });
    await user.click(within(editor).getByRole("radio", { name: "HTML" }));
    expect((await within(editor).findByLabelText<HTMLTextAreaElement>("HTML source")).value).toBe(stored.html);
  });

  it("an empty source goes back to the simple editor without asking", async () => {
    const { user } = await openWriting();
    const editor = await newHtmlSignature(user);
    await user.click(within(editor).getByRole("radio", { name: "Simple" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(await within(editor).findByRole("textbox", { name: "Signature" })).toBeTruthy();
  });

  it("finds nothing serious with the HTML editor, its preview and report open", async () => {
    const { user } = await openWriting();
    const editor = await newHtmlSignature(user);
    typeSource(editor, '<p onclick="x()">Ada</p><img src="https://cdn.example.com/logo.png" alt="">');
    await within(editor).findByTestId("signature-html-report");
    await within(editor).findByTestId("signature-html-remote");
    expect(await seriousFindings()).toEqual([]);
  });
});

describe("HTML signatures in the composer", () => {
  const html = makeSignature({
    id: "sig-html",
    name: "Company",
    kind: "html",
    html: '<table><tr><td style="color:#0a66c2"><strong>Ada</strong></td></tr></table>',
    text: "Ada",
  });
  const simple = makeSignature({ id: "sig-simple", name: "Short", html: "<p>A.</p>", text: "A." });

  function setup(theme: "light" | "dark" = "light") {
    const draft = makeDraft({ accountId: ADA.id, format: "html", bodyHtml: "<p>Hallo</p>", to: [{ name: null, email: "grace@example.org" }] });
    const core = mockCore({
      accounts: [ADA],
      mailboxes: standardMailboxes(),
      messages: { 1: makeMessages(2) },
      preferences: { theme, language: "en" },
      compose: {
        drafts: [draft],
        identities: { [ADA.id]: [makeIdentity({ id: 1, accountId: ADA.id, email: ADA.email, signatureNew: "sig-html", signatureReply: null })] },
      },
      snippets: { signatures: [html, simple] },
    });
    return { core, draft, ...renderApp() };
  }

  async function open(draft: ReturnType<typeof makeDraft>) {
    await screen.findByRole("button", { name: "New message" });
    act(() => {
      useComposerStore.getState().open({ kind: "draft", draftId: draft.id, draft });
    });
    return screen.findByTestId("composer-rich-body", {}, { timeout: 10_000 });
  }

  it("shows an HTML signature in the mail frame as it is sent, below the text", async () => {
    const { core, draft } = setup();
    await open(draft);
    const signature = await screen.findByTestId("composer-signature");
    const frame = await within(signature).findByTestId("composer-signature-frame");
    expect(frame.tagName).toBe("IFRAME");
    expect(frame.getAttribute("sandbox")).toBe("allow-same-origin");
    expect(frame.getAttribute("tabindex")).toBe("-1");
    expect(frame.getAttribute("title")).toBe("Signature as it is sent");
    expect(frame.getAttribute("srcdoc")).toContain("<table>");
    expect(frame.getAttribute("data-colors")).toBe("original");
    expect(core.callsOf("render_signature")).toEqual([{ signatureId: "sig-html", scheme: "light" }]);
    // The page itself holds none of the signature's HTML, and no separator line in front of it.
    expect(signature.querySelector("table, strong, [style]")).toBeNull();
    expect(signature.textContent).toBe("");
    expect(screen.getByTestId("composer-writing").contains(signature)).toBe(true);
  });

  it("asks the core for the dark rendering in the dark theme", async () => {
    const { core, draft } = setup("dark");
    await open(draft);
    const frame = await screen.findByTestId("composer-signature-frame");
    expect(frame.getAttribute("data-colors")).toBe("adapted");
    expect(core.callsOf("render_signature")).toEqual([{ signatureId: "sig-html", scheme: "dark" }]);
  });

  it("the signature choice works as before: a simple one shows as text again", async () => {
    const { draft, user } = setup();
    await open(draft);
    await screen.findByTestId("composer-signature-frame");
    const { chooseInComposerMenu } = await import("./support/composerMenus");
    await chooseInComposerMenu(user, "composer-options", "Short");
    await waitFor(() => {
      expect(screen.getByTestId("composer-signature").textContent).toBe("-- A.");
    });
    expect(screen.queryByTestId("composer-signature-frame")).toBeNull();
    await chooseInComposerMenu(user, "composer-options", "Company");
    expect(await screen.findByTestId("composer-signature-frame")).toBeTruthy();
  });

  it("shows a signature the core cannot render in place", async () => {
    const draft = makeDraft({ accountId: ADA.id, format: "html", bodyHtml: "<p>Hallo</p>" });
    mockCore({
      accounts: [ADA],
      mailboxes: standardMailboxes(),
      messages: { 1: makeMessages(2) },
      compose: { drafts: [draft], identities: { [ADA.id]: [makeIdentity({ id: 1, accountId: ADA.id, email: ADA.email, signatureNew: "sig-html" })] } },
      snippets: { signatures: [html] },
      failures: { render_signature: ipcError("not_found") },
    });
    renderApp();
    await open(draft);
    const error = await screen.findByTestId("composer-signature-error");
    expect(error.textContent).toContain("The signature could not be shown.");
  });
});

describe("Thunderbird takeover of HTML signatures", () => {
  const preview: TakeoverPreview = {
    token: "0".repeat(31) + "9",
    profileName: "t3stpr0f.default-release",
    accounts: [
      {
        index: 0,
        kind: "imap",
        name: "Alice (Thunderbird)",
        email: "alice@vicemail.test",
        displayName: "Alice Example",
        imap: { host: "127.0.0.1", port: 1993, security: "tls", username: "alice@vicemail.test" },
        smtp: { host: "127.0.0.1", port: 1465, security: "tls", username: "alice@vicemail.test" },
        wasUnencrypted: false,
        identities: [
          {
            email: "alice@vicemail.test",
            name: "Alice Example",
            replyTo: null,
            signature: { html: true, preview: "Alice\nExample Ltd.", fromFile: true, remoteHosts: ["cdn.example.com"] },
            signatureUnreadable: false,
          },
          {
            email: "alice@work.test",
            name: "Alice Example",
            replyTo: null,
            signature: { html: true, preview: "Alice (work)", fromFile: false, remoteHosts: ["cdn.example.com", "img.example.org"] },
            signatureUnreadable: false,
          },
        ],
        alreadySetUp: false,
      },
    ],
    folders: [],
  };
  const alice = makeAccount({ id: "22222222-2222-4222-8222-222222222222", email: "alice@vicemail.test", writesEnabled: true });

  async function openPreview() {
    const core = mockCore({
      accounts: [alice],
      mailboxes: standardMailboxes(alice.id),
      stage19: { profiles: [{ index: 0, name: "default-release", isDefault: true }], previews: [preview] },
    });
    const rendered = renderApp();
    await screen.findByRole("navigation", { name: "Views" });
    act(() => {
      useUiStore.getState().showAccountsPage({ kind: "thunderbird" });
    });
    await rendered.user.click(await screen.findByTestId("takeover-profile-open"));
    return { core, page: await screen.findByTestId("takeover-preview"), ...rendered };
  }

  it("offers to embed the signatures' images, off by default, naming the hosts", async () => {
    const { core, page, user } = await openPreview();
    const box = within(page).getByRole<HTMLInputElement>("checkbox", { name: /Fetch the images of the signatures once and embed them/ });
    expect(box.checked).toBe(false);
    expect(box.closest("label")?.textContent).toContain("(cdn.example.com, img.example.org)");
    expect(await seriousFindings()).toEqual([]);
    await user.click(within(page).getByTestId("takeover-apply"));
    await waitFor(() => {
      expect(core.callsOf("apply_thunderbird_account")).toHaveLength(1);
    });
    expect(core.callsOf("apply_thunderbird_account")[0]).toMatchObject({ index: 0, accountId: alice.id, embedRemoteImages: false });
    expect(box.disabled).toBe(true);
  });

  it("embeds them when ticked", async () => {
    const { core, page, user } = await openPreview();
    await user.click(within(page).getByTestId("takeover-embed-images"));
    await user.click(within(page).getByTestId("takeover-apply"));
    await waitFor(() => {
      expect(core.callsOf("apply_thunderbird_account")[0]).toMatchObject({ embedRemoteImages: true });
    });
  });
});

describe("settings search", () => {
  it("finds the signatures by “HTML signature” and „HTML-Signatur“", () => {
    const titles = (language: "en" | "de", query: string) =>
      searchSettings(resolveIndex(createI18n(language).t), query).flatMap((group) => group.hits.map((hit) => `${group.section}: ${hit.entry.title}`));
    expect(titles("en", "HTML signature")).toContain("compose: Signatures");
    expect(titles("de", "HTML-Signatur")).toContain("compose: Signaturen");
  });
});
