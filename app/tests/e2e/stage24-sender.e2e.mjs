// Stage 24, item 6 (decision 0092) in the real app against the local test server, in German:
// the warning that a sender may not be genuine.
// 1. A mail named "PayPal" from paypa1.com: the reading pane warns with two reasons (the name
//    claims the brand, the domain imitates paypal.com); screenshots light and dark at 1440×900.
// 2. A bank mail whose `Authentication-Results` (on top, as the receiving server writes it)
//    says DMARC failed for an enforcing domain: one reason, the server's verdict.
// 3. An ordinary mail (DMARC passed): no warning.
// 4. "Absender vertrauen": the warning gives way to a quiet line with "Rückgängig"; opened again,
//    the mail shows no warning; Settings → Lesen lists the address and takes trust back, and the
//    warning returns. "Rückgängig" right after trusting works as well.
// The messages are appended with IMAP APPEND, so their header is exactly as written here (the
// test server adds nothing). Sets up and removes alice itself, takes nothing from other specs.
// Screenshots go to tests/e2e/screenshots/stage24-sender-*.png, the facts to stage24-sender-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, openSettings, openView, screenshot, SCREENSHOT_DIR, testId } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages } from "./support/testmail.mjs";

const report = { screenshots: [], steps: {} };
const RUN = Date.now().toString(36);
let account = null;
let preferencesBefore = null;
let sizeBefore = null;

function writeEml(name, lines) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vicemail-s24-"));
  const file = path.join(dir, name);
  fs.writeFileSync(file, lines.join("\r\n"));
  return file;
}

const SUBJECTS = {
  spoofed: `Ihr Konto wurde eingeschränkt ${RUN}`,
  dmarc: `Wichtige Mitteilung zu Ihrem Depot ${RUN}`,
  normal: `Kaffee morgen? ${RUN}`,
};

function messages() {
  const date = new Date().toUTCString();
  const text = (body) => ["MIME-Version: 1.0", "Content-Type: text/plain; charset=utf-8", "Content-Transfer-Encoding: 8bit", "", body, ""];
  return [
    writeEml("spoofed.eml", [
      "Received: from relay.example (relay.example [198.51.100.7]) by mx.vicemail.test; " + date,
      "Authentication-Results: mx.vicemail.test; spf=pass smtp.mailfrom=paypa1.com;",
      "\tdkim=pass header.d=paypa1.com; dmarc=pass header.from=paypa1.com",
      `Date: ${date}`,
      'From: "PayPal" <service@paypa1.com>',
      "To: Alice Archer <alice@vicemail.test>",
      `Subject: ${SUBJECTS.spoofed}`,
      `Message-ID: <spoofed.${RUN}@relay.example>`,
      ...text("Bitte bestätigen Sie Ihre Daten innerhalb von 24 Stunden."),
    ]),
    writeEml("dmarc.eml", [
      "Received: from relay.example (relay.example [198.51.100.7]) by mx.vicemail.test; " + date,
      "Authentication-Results: mx.vicemail.test; spf=fail smtp.mailfrom=relay.example;",
      "\tdkim=none; dmarc=fail (p=reject dis=quarantine) header.from=db.com",
      `Date: ${date}`,
      'From: "Deutsche Bank" <service@db.com>',
      "To: Alice Archer <alice@vicemail.test>",
      `Subject: ${SUBJECTS.dmarc}`,
      `Message-ID: <dmarc.${RUN}@relay.example>`,
      ...text("Bitte melden Sie sich an, um die Mitteilung zu lesen."),
    ]),
    writeEml("normal.eml", [
      "Received: from mail.example.org by mx.vicemail.test; " + date,
      "Authentication-Results: mx.vicemail.test; dkim=pass header.d=example.org; dmarc=pass header.from=example.org",
      `Date: ${date}`,
      "From: Anna Schmidt <anna@example.org>",
      "To: Alice Archer <alice@vicemail.test>",
      `Subject: ${SUBJECTS.normal}`,
      `Message-ID: <normal.${RUN}@example.org>`,
      ...text("Morgen um zehn im Café?"),
    ]),
  ];
}

async function setTheme(theme) {
  const current = await coreCall("get_preferences");
  await coreCall("set_preferences", { preferences: { ...current, theme, language: "de" } });
  await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset.theme)) === theme, {
    timeout: 10000,
    timeoutMsg: `no ${theme} theme`,
  });
}

/** The one-time update question (decision 0037) may come up at any time: "No, thanks". */
async function dismissUpdateQuestion() {
  if (await testId("update-consent-no").isExisting()) {
    await testId("update-consent-no").click();
    await testId("update-consent").waitForExist({ reverse: true });
  }
}

async function openRow(subject) {
  await openView("inbox");
  const row = await browser.$(`//*[@role="option" or @role="treeitem"][contains(., "${subject}")]`);
  await row.waitForExist({ timeout: 60000 });
  await row.click();
  await browser.waitUntil(
    async () => browser.execute((s) => document.querySelector('[data-testid="reading-pane"] article')?.textContent?.includes(s) ?? false, subject),
    { timeout: 20000, timeoutMsg: `${subject} did not open` },
  );
  await testId("message-card").waitForExist({ timeout: 20000 });
}

/** The warning's reasons as the reader sees them, or null without a warning. */
const warning = () =>
  browser.execute(() => {
    const note = document.querySelector('[data-testid="sender-warning"]');
    if (!note) return null;
    const title = document.getElementById(note.getAttribute("aria-labelledby") ?? "")?.textContent ?? null;
    return {
      role: note.getAttribute("role"),
      title,
      kinds: note.getAttribute("data-reasons"),
      lines: [...note.querySelectorAll("li")].map((li) => li.textContent),
      background: getComputedStyle(note).backgroundColor,
    };
  });

describe("stage 24: is the sender genuine?", () => {
  before(async () => {
    await attach();
    preferencesBefore = await coreCall("get_preferences");
    await setTheme("light");
    sizeBefore = await browser.getWindowSize();
    await browser.setWindowSize(1440, 900);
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
    await coreCall("set_reading_preferences", { preferences: { markReadOnOpen: "never", blockTrackers: true, cleanLinks: true } });
    for (const left of await coreCall("list_trusted_senders")) await coreCall("untrust_sender", { address: left.address });
    await appendMessages("INBOX", messages());
    await coreCall("retry_account", { accountId: account.id });
    await dismissUpdateQuestion();
  });

  after(async () => {
    for (const left of await coreCall("list_trusted_senders").catch(() => [])) {
      await coreCall("untrust_sender", { address: left.address }).catch(() => undefined);
    }
    if (sizeBefore) await browser.setWindowSize(sizeBefore.width, sizeBefore.height).catch(() => undefined);
    if (preferencesBefore) await coreCall("set_preferences", { preferences: preferencesBefore }).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "stage24-sender-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  it("1: warns about a brand's name from a look-alike domain, with two reasons", async () => {
    await openRow(SUBJECTS.spoofed);
    await testId("sender-warning").waitForExist({ timeout: 20000 });
    const shown = await warning();
    assert.equal(shown.role, "note");
    assert.equal(shown.title, "Vorsicht: Der Absender ist vielleicht nicht echt");
    assert.equal(shown.kinds, "nameClaimsBrand lookalike");
    assert.deepEqual(shown.lines, ["Der Name sagt „PayPal“, die Adresse ist von paypa1.com.", "paypa1.com sieht aus wie paypal.com."]);
    report.steps.spoofed = shown;
    for (const theme of ["light", "dark"]) {
      await setTheme(theme);
      await browser.pause(200);
      report.steps[`spoofed-${theme}`] = (await warning()).background;
      report.screenshots.push(await screenshot(`stage24-sender-${theme}`));
    }
    await setTheme("light");
  });

  it("2: says when the user's own mail server failed the DMARC check", async () => {
    await openRow(SUBJECTS.dmarc);
    await testId("sender-warning").waitForExist({ timeout: 20000 });
    const shown = await warning();
    assert.equal(shown.kinds, "authFailed");
    assert.deepEqual(shown.lines, ["Die Absenderprüfung (DMARC) deines Mailservers ist für db.com fehlgeschlagen."]);
    report.steps.dmarc = shown;
    report.screenshots.push(await screenshot("stage24-sender-dmarc-light"));
  });

  it("3: stays quiet for an ordinary mail", async () => {
    await openRow(SUBJECTS.normal);
    await testId("mail-frame").waitForExist({ timeout: 20000 }).catch(() => undefined);
    await browser.pause(300);
    assert.equal(await warning(), null);
    report.steps.normal = "no warning";
  });

  it("4: trusting hides the warning, with undo here and in Settings → Lesen", async () => {
    await openRow(SUBJECTS.spoofed);
    await testId("sender-warning").waitForExist({ timeout: 20000 });
    await testId("sender-trust").click();
    const done = await testId("sender-trusted");
    await done.waitForExist({ timeout: 10000 });
    assert.match(await done.getText(), /Du vertraust service@paypa1\.com/);
    report.screenshots.push(await screenshot("stage24-sender-trusted-light"));
    assert.deepEqual(
      (await coreCall("list_trusted_senders")).map((s) => s.address),
      ["service@paypa1.com"],
    );
    // "Rückgängig" right away: the warning is back.
    await testId("sender-trust-undo").click();
    await testId("sender-warning").waitForExist({ timeout: 10000 });
    assert.deepEqual(await coreCall("list_trusted_senders"), []);

    // Trusted again: opened another time, the message shows no warning.
    await testId("sender-trust").click();
    await testId("sender-trusted").waitForExist({ timeout: 10000 });
    await openRow(SUBJECTS.normal);
    await openRow(SUBJECTS.spoofed);
    await browser.pause(300);
    assert.equal(await warning(), null);
    assert.equal(await testId("sender-trusted").isExisting(), false);

    // Settings → Lesen lists it and takes trust back.
    await openSettings("reading");
    const list = await testId("trusted-senders");
    await list.waitForExist({ timeout: 10000 });
    // In the page: WebDriver's own scrolling waits for animation frames a test window may not get.
    await browser.execute(() => document.querySelector('[data-testid="trusted-senders"]')?.scrollIntoView({ block: "center" }));
    assert.match(await list.getText(), /service@paypa1\.com/);
    report.screenshots.push(await screenshot("stage24-sender-settings-light"));
    await testId("untrust-sender").click();
    await testId("trusted-senders-empty").waitForExist({ timeout: 10000 });
    assert.deepEqual(await coreCall("list_trusted_senders"), []);
    await openRow(SUBJECTS.spoofed);
    await testId("sender-warning").waitForExist({ timeout: 20000 });
    report.steps.trust = "trusted, undone, trusted, hidden on reopening, taken back in the settings";
    assert.deepEqual(await cspViolations(), []);
  });
});
