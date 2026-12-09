// Stage 29, item 1 (decision 0097): "Von" lists the sender addresses of every account, in the
// real app against the local test server, in German at 1440×900:
// 1. A new mail in alice's account ("Privat"): the draft reaches her Drafts folder on the server.
//    "Von" lists both accounts, each with its name and colour; bob ("Arbeit") is read-only, so
//    his address is shown but cannot be chosen, and his group says where to allow changes.
//    Screenshots of the open menu, light and dark.
// 2. Bob may write: his address chosen, the draft moves to his account (the app's draft list
//    and the chip say so) and leaves alice's Drafts folder on the server.
// 3. Sent: it goes out from bob (alice receives it from bob@vicemail.test), the copy lies in bob's
//    Sent folder and not in alice's, and no draft is left in either Drafts folder.
//
// The menu entries are clicked through WebDriver, which dispatches the events inside the page
// (macOS blocks synthetic OS-level mouse events). Sets up alice and bob itself and removes them
// again; sends one `S29 sender <run>` message to alice. Puts the theme, the compose settings and
// the window size back. Screenshots: tests/e2e/screenshots/stage29-*.png; facts in
// stage29-sender-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { $, browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, SCREENSHOT_DIR, testId } from "./support/app.mjs";
import { ALICE, SERVER, markedMessages } from "./support/testmail.mjs";

const BOB = { email: "bob@vicemail.test", password: "bob-test-pw" };
const RUN = Date.now().toString(36);
const SUBJECT = `S29 sender ${RUN}`;
const report = { screenshots: [], steps: {} };
let alice = null;
let bob = null;
let composeSettingsBefore = null;
let preferencesBefore = null;
let sizeBefore = null;

async function addAccount(who, displayName) {
  return coreCall("add_account", {
    settings: {
      email: who.email,
      displayName,
      imap: { host: SERVER.host, port: SERVER.imapsPort, security: "tls", username: who.email },
      smtp: { host: SERVER.host, port: SERVER.smtpsPort, security: "tls", username: who.email },
    },
    password: who.password,
  });
}

async function setTheme(theme) {
  const current = await coreCall("get_preferences");
  await coreCall("set_preferences", { preferences: { ...current, theme, language: "de" } });
  await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset.theme)) === theme, {
    timeout: 10000,
    timeoutMsg: `the theme did not switch to ${theme}`,
  });
}

/** A screenshot of the window as it is (the open menu keeps the focus it has). */
async function shot(name) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await browser.execute(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
  await browser.pause(200);
  const file = path.join(SCREENSHOT_DIR, `${name}.png`);
  await browser.saveScreenshot(file);
  report.screenshots.push(file);
}

/** The open "Von" menu as the page shows it: per group its name, colour, note and entries. */
const fromMenu = () =>
  browser.execute(() => {
    const menu = document.querySelector('[data-testid="composer-identity-menu"]');
    if (!menu) return null;
    const box = menu.getBoundingClientRect();
    return {
      box: { top: box.top, bottom: box.bottom, left: box.left, right: box.right },
      window: { width: window.innerWidth, height: window.innerHeight },
      groups: [...menu.querySelectorAll('[role="group"]')].map((group) => {
        const label = document.getElementById(group.getAttribute("aria-labelledby") ?? "");
        const note = document.getElementById(group.getAttribute("aria-describedby") ?? "");
        return {
          label: label?.textContent ?? null,
          color: label?.querySelector("[data-color]")?.getAttribute("data-color") ?? null,
          note: note?.textContent ?? null,
          entries: [...group.querySelectorAll('[role="menuitemradio"]')].map((entry) => ({
            text: entry.textContent,
            checked: entry.getAttribute("aria-checked") === "true",
            disabled: entry.getAttribute("aria-disabled") === "true",
            testid: entry.dataset.testid,
          })),
        };
      }),
    };
  });

async function openFrom() {
  const chip = await testId("composer-identity");
  await chip.waitForExist({ timeout: 20000 });
  if ((await chip.getAttribute("aria-expanded")) !== "true") await chip.click();
  await testId("composer-identity-menu").waitForExist({ timeout: 10000 });
  return fromMenu();
}

async function closeFrom() {
  await browser.keys("Escape");
  await testId("composer-identity-menu").waitForExist({ reverse: true, timeout: 5000 });
}

/** Waits until the server shows `wanted(marked)` for the test's messages; returns what it shows. */
async function onServer(wanted, what, timeout = 90000) {
  let found = null;
  await browser.waitUntil(
    async () => {
      found = await markedMessages(SUBJECT);
      return wanted(found);
    },
    { timeout, interval: 1000, timeoutMsg: `${what}: ${JSON.stringify(found)}` },
  );
  return found;
}

const folders = (list) => list.map((m) => m.folder).sort();

describe("stage 29: From with the addresses of every account", () => {
  before(async () => {
    await attach();
    preferencesBefore = await coreCall("get_preferences");
    await setTheme("light");
    sizeBefore = await browser.getWindowSize();
    await browser.setWindowSize(1440, 900);
    alice = await addAccount(ALICE, "Alice Archer");
    bob = await addAccount(BOB, "Bob Baker");
    await browser.waitUntil(
      async () => {
        const accounts = await coreCall("list_accounts");
        return accounts.length === 2 && accounts.every((a) => a.status.state === "idle" && a.status.lastSyncAt !== null);
      },
      { timeout: 300000, interval: 500, timeoutMsg: "the first syncs did not finish" },
    );
    if (await testId("update-consent-no").isExisting()) await testId("update-consent-no").click();
    await coreCall("set_update_auto_check", { enabled: false }).catch(() => undefined);
    // Names in the list (decision 0078); bob stays read-only for now.
    await coreCall("rename_account", { accountId: alice.id, name: "Privat" });
    await coreCall("rename_account", { accountId: bob.id, name: "Arbeit" });
    await coreCall("set_writes_enabled", { accountId: alice.id, enabled: true });
    composeSettingsBefore = await coreCall("get_compose_settings");
    await coreCall("set_compose_settings", { settings: { ...composeSettingsBefore, sendDelaySeconds: 0, attachmentReminder: false } });
  });

  after(async () => {
    if (composeSettingsBefore) await coreCall("set_compose_settings", { settings: composeSettingsBefore }).catch(() => undefined);
    if (preferencesBefore) await coreCall("set_preferences", { preferences: preferencesBefore }).catch(() => undefined);
    if (sizeBefore) await browser.setWindowSize(sizeBefore.width, sizeBefore.height).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "stage29-sender-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  it("1: a new mail in alice's account lists both accounts in Von, bob's read-only address not selectable", async () => {
    // Alice's inbox open: "Neue Nachricht" writes from her account.
    await browser.waitUntil(
      () =>
        browser.execute((id) => {
          const inbox = document.querySelector(`[data-testid="sidebar-account-section-${id}"] [data-folder-role="inbox"]`);
          inbox?.click();
          return inbox?.getAttribute("aria-current") === "page";
        }, alice.id),
      { timeout: 20000, timeoutMsg: "alice's inbox did not open" },
    );
    await testId("toolbar-compose").click();
    await testId("composer-subject").waitForExist({ timeout: 20000 });
    const to = await $('[data-testid="composer-to"] [data-testid="recipient-input"]');
    await to.setValue(`${ALICE.email},`);
    await testId("composer-subject").setValue(SUBJECT);
    const editor = await testId("composer-rich-body");
    await editor.click();
    await browser.keys(["H", "a", "l", "l", "o", " ", "A", "l", "i", "c", "e"]);
    // Saved locally once typing pauses.
    let draft = null;
    await browser.waitUntil(
      async () => {
        draft = (await coreCall("list_drafts", { accountId: null })).find((d) => d.subject === SUBJECT) ?? null;
        return draft !== null;
      },
      { timeout: 20000, interval: 500, timeoutMsg: "the draft was not saved" },
    );
    report.steps.started = draft;
    assert.equal(draft.accountId, alice.id, "a new mail starts in the account that is open");
    // The draft reaches alice's Drafts folder (after the quiet period of the server save).
    const first = await onServer((m) => m.alice.some((x) => x.folder === "Drafts"), "the draft in alice's Drafts folder");
    report.steps.firstOnServer = first;

    const menu = await openFrom();
    report.steps.menuReadOnly = menu;
    assert.deepEqual(
      menu.groups.map((g) => g.label),
      ["Privat", "Arbeit"],
    );
    const [privat, arbeit] = menu.groups;
    assert.equal(privat.note, null);
    assert.deepEqual(
      privat.entries.map((e) => [e.text, e.checked, e.disabled]),
      [["Alice Archer · alice@vicemail.test", true, false]],
    );
    assert.equal(arbeit.note, "Nur lesen. Zum Senden schalte unter Einstellungen → Konten „Änderungen erlauben“ ein.");
    assert.deepEqual(
      arbeit.entries.map((e) => [e.text, e.checked, e.disabled]),
      [["Bob Baker · bob@vicemail.test", false, true]],
    );
    assert.notEqual(privat.color, arbeit.color, "each account in its colour");
    assert.ok(menu.box.bottom <= menu.window.height && menu.box.top >= 0, `the menu lies in the window: ${JSON.stringify(menu.box)}`);
    // A click on bob's address does nothing while he is read-only.
    await testId(arbeit.entries[0].testid).click();
    await browser.pause(500);
    assert.equal((await coreCall("get_draft", { draftId: draft.id })).accountId, alice.id, "still alice's");
    await shot("stage29-from-readonly-light");
    await setTheme("dark");
    await shot("stage29-from-readonly-dark");
    await setTheme("light");
    await closeFrom();
  });

  it("2: with bob allowed to write, his address moves the draft to his account and out of alice's Drafts", async () => {
    await coreCall("set_writes_enabled", { accountId: bob.id, enabled: true });
    let menu = null;
    await browser.waitUntil(
      async () => {
        menu = await openFrom();
        const ok = menu.groups[1]?.entries[0]?.disabled === false;
        if (!ok) await closeFrom();
        return ok;
      },
      { timeout: 20000, interval: 500, timeoutMsg: "bob's address did not become selectable" },
    );
    report.steps.menuWritable = menu;
    assert.equal(menu.groups[1].note, null);
    await shot("stage29-from-menu-light");
    await setTheme("dark");
    await shot("stage29-from-menu-dark");
    await setTheme("light");

    await testId(menu.groups[1].entries[0].testid).click();
    await browser.waitUntil(async () => (await testId("composer-identity").getAttribute("aria-label")) === "Von: Bob Baker · bob@vicemail.test", {
      timeout: 20000,
      timeoutMsg: "the chip did not change to bob",
    });
    const draft = (await coreCall("list_drafts", { accountId: bob.id })).find((d) => d.subject === SUBJECT);
    report.steps.moved = draft ?? null;
    assert.ok(draft, "the draft is bob's now");
    assert.equal((await coreCall("list_drafts", { accountId: alice.id })).filter((d) => d.subject === SUBJECT).length, 0);
    const color = await browser.execute(() => document.querySelector('[data-testid="composer-identity-color"]')?.getAttribute("data-color"));
    assert.equal(color, menu.groups[1].color, "the chip has bob's colour");
    const left = await onServer((m) => !m.alice.some((x) => x.folder === "Drafts"), "alice's Drafts folder still has the draft");
    report.steps.afterMove = left;
    await shot("stage29-moved-light");
  });

  it("3: sent, it goes out from bob, its copy in bob's Sent folder, no draft left anywhere", async () => {
    await testId("composer-send").click();
    await testId("composer").waitForExist({ reverse: true, timeout: 20000 });
    await browser.waitUntil(
      async () => (await coreCall("list_outgoing", { accountId: bob.id, before: null, limit: 50 })).some((m) => m.subject === SUBJECT && m.state === "sent"),
      { timeout: 60000, interval: 500, timeoutMsg: `${SUBJECT} was not sent from bob` },
    );
    assert.equal(
      (await coreCall("list_outgoing", { accountId: alice.id, before: null, limit: 50 })).filter((m) => m.subject === SUBJECT).length,
      0,
      "nothing went out through alice",
    );
    const found = await onServer(
      (m) => m.alice.some((x) => x.folder === "INBOX") && m.bob.some((x) => x.folder === "Sent") && !m.bob.some((x) => x.folder === "Drafts"),
      "delivered, filed in bob's Sent folder, his draft removed",
    );
    report.steps.sent = found;
    assert.deepEqual(folders(found.alice), ["INBOX"], "alice: delivered only, no copy in her Sent or Drafts folder");
    assert.deepEqual(folders(found.bob), ["Sent"], "bob: the sent copy only");
    assert.match(found.alice[0].from, /bob@vicemail\.test/, "it came from bob");
    assert.match(found.bob[0].from, /bob@vicemail\.test/);
    assert.deepEqual(await cspViolations(), [], "CSP violations");
  });
});
