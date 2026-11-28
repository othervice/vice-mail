// Stage 24, items 4 and 5 (decisions 0090, 0091) in the real app against the local test server, in
// German at 1440×900:
// 1. Swiping left over a row of alice's inbox (two-finger wheel events, dispatched on the row in
//    the page: macOS lets no synthetic trackpad events reach the window) shows "Archivieren"
//    behind it, latches past the mark, and archives on release: the row leaves at once (a copy
//    slides out, the next row glides up), the server has it in Archive; "Rückgängig" brings it
//    back, on the server too.
// 2. Swiping right marks an unread row read, and once more unread again; the row stays.
// 3. Letting go before the mark runs nothing; a vertical wheel over the rows is never cancelled.
// 4. Screenshots (light and dark): a row swiped left and right, before and after the mark, and
//    the setting in Einstellungen → Lesen.
// 5. No CSP violation (the motion goes through the CSSOM and the Web Animations API only).
//
// Sets up alice itself (writable), appends `S24 swipe <run>` messages to her INBOX, and removes
// the account again. Screenshots go to tests/e2e/screenshots/s24-swipe-*.png, the facts to
// s24-swipe-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, openSettings, screenshot, SCREENSHOT_DIR, setConversations, setSidebar, testId } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages, folderCount } from "./support/testmail.mjs";

const RUN = Date.now().toString(36);
const MARK = `S24 swipe ${RUN}`;
const report = { screenshots: [], steps: {} };
let alice = null;
let conversationsBefore = true;

function eml(subject, index) {
  return [
    `Date: ${new Date(Date.now() - index * 60000).toUTCString().replace("GMT", "+0000")}`,
    "From: Grace Hopper <grace@example.org>",
    "To: Alice Archer <alice@vicemail.test>",
    `Subject: ${subject}`,
    `Message-ID: <s24-swipe-${RUN}-${String(index)}@e2e.vicemail.test>`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "",
    `Hallo, das ist ${subject}.`,
    "",
  ].join("\r\n");
}

function writeMessages(subjects) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s24-swipe-"));
  return subjects.map((subject, index) => {
    const file = path.join(dir, `m${String(index)}.eml`);
    fs.writeFileSync(file, eml(subject, index + 1));
    return file;
  });
}

/** The row whose name contains `mark`: its name, whether it is unread, and its swipe state. */
const rowFacts = (mark) =>
  browser.execute((text) => {
    const row = [...document.querySelectorAll('[data-testid="message-list"] [data-testid="message-row"]')].find((r) =>
      r.querySelector('[data-testid="row-name"]')?.textContent?.includes(text),
    );
    if (!row) return null;
    const reveal = row.querySelector('[data-testid="swipe-reveal"]');
    return {
      name: row.querySelector('[data-testid="row-name"]')?.textContent ?? "",
      selected: row.getAttribute("aria-selected"),
      swiping: row.hasAttribute("data-swiping"),
      transform: row.querySelector("[data-swipe-content]")?.style.transform ?? null,
      reveal: reveal
        ? { side: reveal.getAttribute("data-swipe-reveal"), latched: reveal.getAttribute("data-latched") === "true", label: reveal.querySelector('[data-testid="swipe-reveal-label"]')?.textContent ?? null }
        : null,
    };
  }, mark);

/**
 * Wheel events with a horizontal delta on the row's subject, as a two-finger swipe sends them
 * (deltaMode 0, pixels): `deltaX` in `steps` events at once. Positive moves the row to the left
 * (content follows scrolling). Returns whether each event was cancelled.
 */
const swipe = (mark, deltaX, steps = 8) =>
  browser.execute(
    (text, dx, n) => {
      const row = [...document.querySelectorAll('[data-testid="message-list"] [data-testid="message-row"]')].find((r) =>
        r.querySelector('[data-testid="row-name"]')?.textContent?.includes(text),
      );
      if (!row) return null;
      const target = row.querySelector('[data-testid="row-subject"]') ?? row;
      const cancelled = [];
      for (let i = 0; i < n; i += 1) {
        const event = new WheelEvent("wheel", { deltaX: dx / n, deltaY: 0, deltaMode: 0, bubbles: true, cancelable: true });
        target.dispatchEvent(event);
        cancelled.push(event.defaultPrevented);
      }
      return cancelled;
    },
    mark,
    deltaX,
    steps,
  );

/** The swipe's end comes from a quiet moment (no phase API): wait it out. */
const settle = () => browser.pause(600);

/**
 * For a screenshot mid-swipe: the page's timers of the quiet moment (140 ms) wait until `release`.
 * Test-only, in the page; the app has no hook for it.
 */
const holdRelease = () =>
  browser.execute(() => {
    const real = window.setTimeout;
    window.__s24RealSetTimeout = real;
    window.setTimeout = (fn, ms, ...rest) => (ms === 140 ? 0 : real.call(window, fn, ms, ...rest));
  });
const release = () =>
  browser.execute(() => {
    if (window.__s24RealSetTimeout) window.setTimeout = window.__s24RealSetTimeout;
    delete window.__s24RealSetTimeout;
  });

async function setTheme(theme) {
  await coreCall("set_preferences", { preferences: { theme, language: "de" } });
  await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset.theme)) === theme, {
    timeout: 10000,
    timeoutMsg: `no ${theme} theme`,
  });
}

/** A row held mid-swipe at `deltaX`, shot light and dark, then let go below the mark. */
async function shootSwipe(mark, deltaX, name) {
  for (const theme of ["light", "dark"]) {
    await setTheme(theme);
    // From the list's top (WebKit scrolls for synthetic vertical wheels, see the step before).
    await browser.execute(() => {
      const list = document.querySelector('[data-testid="message-list"]');
      if (list) list.scrollTop = 0;
    });
    await holdRelease();
    try {
      await swipe(mark, deltaX);
      // The reveal renders with React's next pass.
      await browser.waitUntil(async () => (await rowFacts(mark))?.reveal !== null, { timeout: 5000, timeoutMsg: `no reveal for ${name}` });
      report.steps[`${name}-${theme}`] = await rowFacts(mark);
      report.screenshots.push(await screenshot(`s24-swipe-${name}-${theme}`));
      // Back to the start before letting go: nothing runs.
      await swipe(mark, -deltaX, 4);
    } finally {
      await release();
    }
    await swipe(mark, 0.5, 1);
    await settle();
  }
  await setTheme("light");
}

const noticeText = () => browser.execute(() => [...document.querySelectorAll('[data-testid="notice"]')].map((n) => n.textContent ?? ""));

describe("stage 24: swiping rows and smooth motion", () => {
  before(async () => {
    await attach();
    await browser.setWindowSize(1440, 900);
    await coreCall("set_preferences", { preferences: { theme: "light", language: "de" } });
    conversationsBefore = (await coreCall("get_ui_preferences")).conversations;
    await setConversations(false);
    const added = await coreCall("add_account", {
      settings: {
        email: ALICE.email,
        displayName: "Alice Archer",
        imap: { host: SERVER.host, port: SERVER.imapsPort, security: "tls", username: ALICE.email },
        smtp: { host: SERVER.host, port: SERVER.smtpsPort, security: "tls", username: ALICE.email },
      },
      password: ALICE.password,
    });
    alice = await coreCall("rename_account", { accountId: added.id, name: "Alice Archer" });
    await browser.waitUntil(
      async () => {
        const [a] = await coreCall("list_accounts");
        return a?.status.state === "idle" && a.status.lastSyncAt !== null;
      },
      { timeout: 300000, interval: 500, timeoutMsg: "the first sync did not finish" },
    );
    await coreCall("set_writes_enabled", { accountId: alice.id, enabled: true });
    await coreCall("set_reading_preferences", { preferences: { markReadOnOpen: "never" } });
    if (await testId("update-consent-no").isExisting()) await testId("update-consent-no").click();
    await appendMessages("INBOX", writeMessages([`${MARK} eins`, `${MARK} zwei`, `${MARK} drei`, `${MARK} vier`]));
    await coreCall("retry_account", { accountId: alice.id });
    await setSidebar(true);
    await browser.waitUntil(
      () =>
        browser.execute(() => {
          const tree = [...document.querySelectorAll('[role="tree"]')].find((t) => (t.getAttribute("aria-label") ?? "").includes("Alice"));
          const inbox = tree?.querySelector('[data-folder-role="inbox"]');
          inbox?.click();
          return inbox?.getAttribute("aria-current") === "page";
        }),
      { timeout: 20000, timeoutMsg: "alice's inbox did not open" },
    );
    await browser.waitUntil(async () => (await rowFacts(`${MARK} vier`)) !== null, { timeout: 60000, timeoutMsg: "the new messages did not arrive" });
  });

  after(async () => {
    await release().catch(() => undefined);
    await coreCall("set_preferences", { preferences: { theme: "light", language: "en" } }).catch(() => undefined);
    await setConversations(conversationsBefore).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "s24-swipe-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  it("shows the action behind a row, latches at the mark, and lets go before it without running anything", async () => {
    await holdRelease();
    try {
      const cancelled = await swipe(`${MARK} drei`, 60);
      assert.ok(cancelled.every(Boolean), "the sideways gesture is kept from the web view");
      // The reveal renders with React's next pass.
      await browser.waitUntil(async () => (await rowFacts(`${MARK} drei`))?.reveal !== null, { timeout: 5000, timeoutMsg: "no reveal" });
      const before = await rowFacts(`${MARK} drei`);
      assert.deepEqual(before.reveal, { side: "left", latched: false, label: "Archivieren" });
      assert.match(before.transform, /translate3d\(-60px/);
      await swipe(`${MARK} drei`, 120);
      await browser.waitUntil(async () => (await rowFacts(`${MARK} drei`))?.reveal?.latched === true, { timeout: 5000, timeoutMsg: "no latch" });
      const latched = await rowFacts(`${MARK} drei`);
      assert.equal(latched.reveal?.latched, true, "past the mark it latches");
      // Back below the mark before letting go.
      await swipe(`${MARK} drei`, -150, 4);
      await browser.waitUntil(async () => (await rowFacts(`${MARK} drei`))?.reveal?.latched === false, { timeout: 5000, timeoutMsg: "still latched" });
      report.steps.unlatched = await rowFacts(`${MARK} drei`);
      assert.equal(report.steps.unlatched.reveal?.latched, false);
    } finally {
      await release();
    }
    await swipe(`${MARK} drei`, 0.5, 1);
    await settle();
    const after = await rowFacts(`${MARK} drei`);
    assert.equal(after.reveal, null, "the row sprang back");
    assert.equal(after.swiping, false);
    assert.equal((await folderCount("Archive", `${MARK} drei`)).count, 0, "nothing was archived");
  });

  it("archives on a swipe left past the mark, on the server too, and Undo brings it back", async () => {
    const cancelled = await swipe(`${MARK} zwei`, 200);
    assert.ok(cancelled.every(Boolean));
    await browser.waitUntil(async () => (await rowFacts(`${MARK} zwei`)) === null, { timeout: 5000, timeoutMsg: "the row did not leave the list" });
    await browser.waitUntil(async () => (await noticeText()).some((t) => t.includes("Archiviert")), { timeoutMsg: "no undo notice" });
    await browser.waitUntil(async () => ((await folderCount("Archive", `${MARK} zwei`)).count) === 1, { timeout: 30000, interval: 500, timeoutMsg: "the server did not archive it" });
    report.steps.archived = { archive: 1 };
    // Copies of leaving rows are gone again, and none of them is an option.
    await browser.waitUntil(async () => (await browser.execute(() => document.querySelector('[data-testid="list-leaving"]')?.childElementCount ?? -1)) === 0, {
      timeout: 5000,
      timeoutMsg: "the leaving copy stayed",
    });
    await testId("notice-undo").click();
    await browser.waitUntil(async () => (await rowFacts(`${MARK} zwei`)) !== null, { timeout: 10000, timeoutMsg: "the row did not come back" });
    await browser.waitUntil(async () => ((await folderCount("INBOX", `${MARK} zwei`)).count) === 1 && ((await folderCount("Archive", `${MARK} zwei`)).count) === 0, {
      timeout: 30000,
      interval: 500,
      timeoutMsg: "the server did not take the archive back",
    });
    report.steps.undone = { inbox: 1 };
  });

  it("marks read on a swipe right and unread on the next; the row stays", async () => {
    const before = await rowFacts(`${MARK} vier`);
    assert.ok(before.name.startsWith("Ungelesen"), `unread at first: ${before.name}`);
    await holdRelease();
    try {
      await swipe(`${MARK} vier`, -200);
      await browser.waitUntil(async () => (await rowFacts(`${MARK} vier`))?.reveal?.latched === true, { timeout: 5000, timeoutMsg: "no latched reveal" });
      report.steps.readReveal = (await rowFacts(`${MARK} vier`)).reveal;
      assert.deepEqual(report.steps.readReveal, { side: "right", latched: true, label: "Gelesen" });
    } finally {
      await release();
    }
    await swipe(`${MARK} vier`, -0.5, 1);
    await browser.waitUntil(async () => !(await rowFacts(`${MARK} vier`)).name.startsWith("Ungelesen"), { timeout: 10000, timeoutMsg: "not marked read" });
    await settle();
    await swipe(`${MARK} vier`, -200);
    await browser.waitUntil(async () => (await rowFacts(`${MARK} vier`)).name.startsWith("Ungelesen"), { timeout: 10000, timeoutMsg: "not marked unread again" });
    const after = await rowFacts(`${MARK} vier`);
    await browser.waitUntil(async () => !(await rowFacts(`${MARK} vier`)).swiping, { timeout: 5000, timeoutMsg: "the row did not spring back" });
    report.steps.toggled = after.name.slice(0, 60);
  });

  it("never cancels a vertical wheel over the rows", async () => {
    await settle();
    const cancelled = await browser.execute((text) => {
      const row = [...document.querySelectorAll('[data-testid="message-list"] [data-testid="message-row"]')].find((r) =>
        r.querySelector('[data-testid="row-name"]')?.textContent?.includes(text),
      );
      const event = new WheelEvent("wheel", { deltaX: 1, deltaY: 40, deltaMode: 0, bubbles: true, cancelable: true });
      row?.dispatchEvent(event);
      return event.defaultPrevented;
    }, `${MARK} eins`);
    assert.equal(cancelled, false);
    assert.equal((await rowFacts(`${MARK} eins`)).reveal, null);
  });

  it("looks calm before the mark and takes the action's colour past it (screenshots)", async () => {
    await settle();
    await shootSwipe(`${MARK} eins`, 70, "left-before");
    await shootSwipe(`${MARK} eins`, 170, "left-latched");
    await shootSwipe(`${MARK} eins`, -70, "right-before");
    await shootSwipe(`${MARK} eins`, -170, "right-latched");
    // Nothing ran meanwhile.
    assert.notEqual(await rowFacts(`${MARK} eins`), null);
    assert.equal((await folderCount("Archive", `${MARK} eins`)).count, 0);
  });

  it("offers both directions in Einstellungen → Lesen (screenshots)", async () => {
    await openSettings("reading");
    const block = testId("setting-swipe");
    await block.waitForExist();
    await browser.execute(() => document.querySelector('[data-testid="setting-swipe"]')?.closest("section")?.scrollIntoView({ block: "center" }));
    const labels = await browser.execute(() =>
      [...document.querySelectorAll('[data-testid="setting-swipe"] [role="radiogroup"]')].map((group) => ({
        options: [...group.querySelectorAll('[role="radio"]')].map((radio) => radio.textContent),
        checked: group.querySelector('[role="radio"][aria-checked="true"]')?.textContent ?? null,
      })),
    );
    report.steps.setting = labels;
    assert.deepEqual(labels[0]?.options, ["Archivieren", "Löschen", "Gelesen oder ungelesen", "Markieren", "Nichts"]);
    assert.equal(labels[0]?.checked, "Archivieren");
    assert.equal(labels[1]?.checked, "Gelesen oder ungelesen");
    for (const theme of ["light", "dark"]) {
      await setTheme(theme);
      report.screenshots.push(await screenshot(`s24-swipe-setting-${theme}`));
    }
    await setTheme("light");
  });

  it("caused no CSP violation", async () => {
    assert.deepEqual(await cspViolations(), []);
  });
});
