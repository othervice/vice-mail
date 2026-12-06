// Stage 28 (decision 0096): HTML signatures from source, in the real app against the local test
// server. alice's account is added through the core with writes on (she sends to herself).
//
// A. Settings → Writing → Signatures: a new signature switched to "HTML", its source pasted (a
//    table, an own colour, a `data:` PNG): the live preview renders it in the mail frame (table,
//    the colour, the picture loaded), light and "How it may look in dark mode". Saving asks
//    nothing (no image from the web); the field then shows the stored HTML with the picture as
//    `cid:` of the signature's own image.
// B. The composer with that signature as alice's default for new mail shows it in its frame as it
//    is sent. Sent to alice; the copy in her Sent folder (read by Python's email package, not by
//    the app) has the table and the colour in its HTML part, the picture as a `cid:` part of
//    `multipart/related`, `color-scheme: light`, no `data:` and no address on the web, and the
//    text part with `-- `.
//
// Sets up and removes alice itself and deletes the signature again; sends one `S28 signature
// <run>` message to alice. Screenshots: tests/e2e/screenshots/stage28-*.png; facts in
// stage28-html-signature-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { $, browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, openSettings, openView, screenshot, SCREENSHOT_DIR, setComposerFormat, testId } from "./support/app.mjs";
import { ALICE, SERVER, aliceMessage } from "./support/testmail.mjs";

const report = { screenshots: [], steps: {} };
const RUN = Date.now().toString(36);
const NAME = `S28 company ${RUN}`;
const SUBJECT = `S28 signature ${RUN}`;
const BLUE = "#0a66c2";
let account;
let signatureId = null;
let composeSettingsBefore = null;
let preferencesBefore = null;

/** A 32×32 PNG in one colour, made here (no file, no network). */
function solidPng(size, [r, g, b]) {
  const chunk = (type, data) => {
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(zlib.crc32(body) >>> 0);
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bit, RGB, deflate, no filter, not interlaced
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: size }, () => [r, g, b]).flat())]);
  const pixels = Buffer.concat(Array.from({ length: size }, () => row));
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", zlib.deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const LOGO = `data:image/png;base64,${solidPng(32, [10, 102, 194]).toString("base64")}`;

/** What a signature generator hands out: a table, inline styles with a colour, a picture, links. */
const SOURCE = `<table cellpadding="0" cellspacing="0" style="font-family:Arial,sans-serif;color:#1f3864">
  <tr>
    <td style="padding-right:12px;border-right:2px solid ${BLUE}"><img id="logo" src="${LOGO}" width="32" height="32" alt="Example Ltd"></td>
    <td style="padding-left:12px"><strong id="name" style="color:${BLUE}">Alex Example</strong><br>
      <a href="tel:+41440000000">+41 44 000 00 00</a> | <a href="mailto:alex@example.com">alex@example.com</a></td>
  </tr>
</table>`;

/** Sets a React-controlled textarea the way typing does (the native setter, then `input`). */
async function setSource(value) {
  const field = await testId("signature-html-source");
  await field.waitForExist({ timeout: 10000 });
  await browser.execute(
    (el, text) => {
      const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value").set;
      setter.call(el, text);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    },
    field,
    value,
  );
}

/**
 * Inside the frame with `id` (loaded, measured): its colours, whether it has the table, the
 * colour of `#name` and whether the picture loaded.
 */
async function frameFacts(id, colors = null) {
  let facts = null;
  await browser.waitUntil(
    async () => {
      facts = await browser.execute(
        (frameId, wanted) => {
          const frame = document.querySelector(`[data-testid="${frameId}"]`);
          const doc = frame?.contentDocument;
          if (!frame || doc?.readyState !== "complete" || frame.offsetHeight === 0) return null;
          if (wanted !== null && frame.dataset.colors !== wanted) return null;
          const img = doc.querySelector("img");
          const name = doc.querySelector("strong");
          if (!img?.complete || !name) return null;
          return {
            colors: frame.dataset.colors,
            sandbox: frame.getAttribute("sandbox"),
            height: frame.offsetHeight,
            tables: doc.querySelectorAll("table").length,
            nameColor: doc.defaultView.getComputedStyle(name).color,
            imageWidth: img.naturalWidth,
            imageSrc: img.getAttribute("src")?.slice(0, 30) ?? null,
            canvas: doc.defaultView.getComputedStyle(doc.documentElement).backgroundColor,
          };
        },
        id,
        colors,
      );
      return facts !== null;
    },
    { timeout: 20000, interval: 250, timeoutMsg: `the frame ${id} did not show the signature${colors ? ` with ${colors}` : ""}` },
  );
  return facts;
}

/** The app's theme, with English names for the steps (labels such as "New message"). */
async function setTheme(theme) {
  const current = await coreCall("get_preferences");
  await coreCall("set_preferences", { preferences: { ...current, theme, language: "en" } });
  await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset.theme)) === theme, {
    timeout: 10000,
    timeoutMsg: `the theme did not switch to ${theme}`,
  });
}

async function scrollIntoView(id) {
  await browser.execute((testid) => {
    document.querySelector(`[data-testid="${testid}"]`)?.scrollIntoView({ block: "center" });
  }, id);
  await browser.pause(200);
}

describe("stage 28: HTML signatures", () => {
  before(async () => {
    await attach();
    preferencesBefore = await coreCall("get_preferences");
    await setTheme("light");
    account = await coreCall("add_account", {
      settings: {
        email: ALICE.email,
        displayName: "Alice Archer",
        imap: { host: SERVER.host, port: SERVER.imapsPort, security: "tls", username: ALICE.email },
        smtp: { host: SERVER.host, port: SERVER.smtpsPort, security: "tls", username: ALICE.email },
      },
      password: ALICE.password,
    });
    await browser.waitUntil(
      async () => {
        const [a] = await coreCall("list_accounts");
        return a?.status.state === "idle" && a.status.lastSyncAt !== null;
      },
      { timeout: 240000, interval: 500, timeoutMsg: "the first sync did not finish" },
    );
    await coreCall("set_writes_enabled", { accountId: account.id, enabled: true });
    await coreCall("set_update_auto_check", { enabled: false }).catch(() => undefined);
    composeSettingsBefore = await coreCall("get_compose_settings");
    await coreCall("set_compose_settings", { settings: { ...composeSettingsBefore, sendDelaySeconds: 0, attachmentReminder: false } });
  });

  after(async () => {
    if (signatureId) await coreCall("delete_signature", { signatureId }).catch((e) => console.log(`cleanup failed: ${e}`));
    if (composeSettingsBefore) await coreCall("set_compose_settings", { settings: composeSettingsBefore }).catch(() => undefined);
    if (preferencesBefore) await coreCall("set_preferences", { preferences: preferencesBefore }).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "stage28-html-signature-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  it("A: creates an HTML signature from source with a live preview, light and dark", async () => {
    await openSettings("compose");
    await testId("signature-new").click();
    await testId("signature-editor").waitForExist({ timeout: 10000 });
    await testId("signature-name").setValue(NAME);
    const html = $('[data-testid="signature-editor"] [role="radio"][value="html"]');
    await html.click();
    await browser.waitUntil(async () => (await html.getAttribute("aria-checked")) === "true", { timeoutMsg: "HTML is not chosen" });
    await setSource(SOURCE);

    const light = await frameFacts("signature-html-frame", "original");
    report.steps.previewLight = light;
    assert.equal(light.sandbox, "allow-same-origin");
    assert.equal(light.tables, 1, "the table is in the preview");
    assert.equal(light.nameColor, "rgb(10, 102, 194)", "the signature keeps its colour");
    assert.equal(light.imageWidth, 32, "the data: picture shows in the preview");
    // Own colours: the note says the message asks for a light background.
    await testId("signature-html-colors").waitForExist({ timeout: 5000 });
    assert.equal(await testId("signature-html-remote").isExisting(), false, "no picture from the web");
    await scrollIntoView("signature-html-preview");
    report.screenshots.push(await screenshot("stage28-settings-preview-light"));

    // "How it may look in dark mode": the core's rendering for the dark theme.
    await testId("signature-html-dark").click();
    await browser.waitUntil(async () => (await testId("signature-html-dark").getAttribute("aria-pressed")) === "true");
    // The core's rendering for the dark theme: adapted like a mail (a signature with colours of
    // its own may also stay on its white sheet, which the core says with `original`).
    let dark;
    try {
      dark = await frameFacts("signature-html-frame", "adapted");
    } catch {
      dark = await frameFacts("signature-html-frame");
    }
    report.steps.previewDark = dark;
    assert.equal(dark.tables, 1);
    await scrollIntoView("signature-html-preview");
    report.screenshots.push(await screenshot("stage28-settings-preview-dark"));
    await testId("signature-html-dark").click();

    // Saving: no picture from the web, so no question.
    await testId("signature-save").click();
    await testId("signature-saved").waitForExist({ timeout: 20000 });
    assert.equal(await $('[role="alertdialog"]').isExisting(), false, "saving asked about pictures from the web");
    const stored = (await coreCall("list_signatures")).find((s) => s.name === NAME);
    assert.ok(stored, "the signature is stored");
    signatureId = stored.id;
    report.steps.stored = { kind: stored.kind, images: stored.images, html: stored.html };
    assert.equal(stored.kind, "html");
    assert.equal(stored.images.length, 1, "the data: picture became the signature's own image");
    assert.match(stored.html, /<table/);
    assert.match(stored.html, /src="cid:/);
    assert.ok(!stored.html.includes("data:"), "no data: URL in the stored HTML");
    // The field shows what is stored.
    const field = await testId("signature-html-source").getValue();
    assert.equal(field, stored.html);
    await frameFacts("signature-html-frame", "original");
    await testId("signature-item-html").waitForExist({ timeout: 5000 });
    await scrollIntoView("signature-editor");
    report.screenshots.push(await screenshot("stage28-settings-saved"));
    assert.deepEqual(await cspViolations(), [], "CSP violations in the settings");
  });

  it("B: shows it in the composer as it is sent; the sent copy has the table and the picture part", async () => {
    assert.ok(signatureId, "A stored the signature");
    const [identity] = await coreCall("list_compose_identities", { accountId: account.id });
    await coreCall("set_identity_signature_defaults", { identityId: identity.id, newSignature: signatureId, replySignature: null });
    await openView("inbox");
    await $('button[aria-label="New message"]').click();
    await testId("composer-subject").waitForExist({ timeout: 20000 });
    await setComposerFormat("html");
    const facts = await frameFacts("composer-signature-frame", "original");
    report.steps.composer = facts;
    assert.equal(facts.tables, 1);
    assert.equal(facts.nameColor, "rgb(10, 102, 194)");
    assert.equal(facts.imageWidth, 32, "the signature's own picture shows in the composer");
    // Only shown: no stop for Tab, no pointer.
    const frameState = await browser.execute(() => {
      const frame = document.querySelector('[data-testid="composer-signature-frame"]');
      return { tabIndex: frame?.tabIndex ?? null, pointer: frame ? getComputedStyle(frame.parentElement).pointerEvents : null };
    });
    assert.deepEqual(frameState, { tabIndex: -1, pointer: "none" });
    // It follows the app's theme, as the core renders it for the dark theme.
    await setTheme("dark");
    const darkFacts = await frameFacts("composer-signature-frame", "adapted");
    report.steps.composerDark = darkFacts;
    assert.equal(darkFacts.tables, 1);
    assert.equal(darkFacts.imageWidth, 32);
    report.screenshots.push(await screenshot("stage28-composer-dark"));
    await setTheme("light");
    await frameFacts("composer-signature-frame", "original");

    const to = await $('[data-testid="composer-to"] [data-testid="recipient-input"]');
    await to.setValue(`${ALICE.email},`);
    await testId("composer-subject").setValue(SUBJECT);
    const editor = await testId("composer-rich-body");
    await editor.click();
    await browser.keys(["H", "e", "l", "l", "o"]);
    report.screenshots.push(await screenshot("stage28-composer"));
    await testId("composer-send").click();
    await browser.waitUntil(
      async () => (await coreCall("list_outgoing", { accountId: account.id, before: null, limit: 50 })).some((m) => m.subject === SUBJECT && m.state === "sent"),
      { timeout: 60000, interval: 500, timeoutMsg: `${SUBJECT} was not sent` },
    );

    // The copy in alice's Sent folder, read on the server.
    let sent = null;
    await browser.waitUntil(
      async () => {
        sent = await aliceMessage("Sent", SUBJECT);
        return sent.found;
      },
      { timeout: 60000, interval: 1000, timeoutMsg: "no copy in Sent" },
    );
    const htmlPart = sent.parts.find((p) => p.type === "text/html");
    const textPart = sent.parts.find((p) => p.type === "text/plain");
    const images = sent.parts.filter((p) => p.type.startsWith("image/"));
    report.steps.sent = {
      types: sent.parts.map((p) => p.type),
      images: images.map(({ type, contentId, size, magic }) => ({ type, contentId, size, magic })),
      html: htmlPart?.text?.slice(0, 2000) ?? null,
      text: textPart?.text ?? null,
    };
    assert.ok(htmlPart?.text, "an HTML part");
    assert.ok(sent.parts.some((p) => p.type === "multipart/related"), "the picture travels in multipart/related");
    assert.match(htmlPart.text, /<table/, "the table is in the sent HTML");
    assert.match(htmlPart.text, /color:\s*#0a66c2/i, "the signature's colour is in the sent HTML");
    assert.match(htmlPart.text, /<meta name="color-scheme" content="light">/, "a signature with colours declares light only");
    assert.ok(!/data:|https?:\/\/(?!www\.w3\.org)/i.test(htmlPart.text.replace(/<a href="(tel|mailto):[^"]*"/g, "")), "no data: URL and no web address");
    assert.equal(images.length, 1, "one picture part");
    const [image] = images;
    assert.ok(image.magic.startsWith("89504e47"), `a PNG: ${image.magic}`);
    const cid = String(image.contentId).replace(/^<|>$/g, "");
    assert.ok(htmlPart.text.includes(`cid:${cid}`), `the HTML shows the picture part ${cid}`);
    assert.match(textPart?.text ?? "", /^-- $/m, "the text part has the separator");
    assert.match(textPart?.text ?? "", /Alex Example/);
    assert.deepEqual(await cspViolations(), [], "CSP violations in the composer");
  });
});
