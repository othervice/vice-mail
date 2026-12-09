// Stage 29, item 2 (decision 0098) in the real app against the local test server, in German:
// every menu and dropdown of the app stays completely inside the window and is not cut off by
// the area around it, in a small window (900×600) and a large one (1440×900):
// - the toolbar and the head of the list: the inbox's scope ("Alle Posteingänge ▾", the accounts
//   with their addresses), the view menu, "Listenoptionen", the quick filter's tag chip, the
//   reading actions' "Weitere Aktionen", the "…" of the message in the reading pane;
// - the accounts-and-folders column: the "…" of the first and the last account, of the last
//   folder (the column rolled to its end, so the menu has to open above its row), of the views'
//   label and of a view's row;
// - the composer: "Von" (alice's three addresses and bob's, grouped by account; 0097), the
//   paragraph style and "Weitere Formatierung" of the format bar, the send options, "Erinnern" and
//   its panel for a time of one's own, the "…" with the signature, the templates, the suggestions
//   under "An";
// - the search: the contacts while typing and the recent searches under the empty field;
// - the settings: the hits of the settings search; the contacts view's export menu.
// For each one the spec measures the box of the open menu: inside the window, and at its four
// corners and its middle `document.elementFromPoint` gives the menu itself (nothing cuts it off or
// lies over it). A press inside the composer's "Von" menu (pointerdown, then the click) keeps the
// composer and picks the address; the same in the column lying over the content (900 px). Clicks
// are DOM events in the page (`el.click()`, a dispatched `pointerdown`): macOS blocks synthetic
// OS-level mouse events here. Screenshots of a few menus light and dark at both sizes.
//
// Sets up alice (writable, two more addresses) and bob (read-only) itself unless they exist, and
// removes what it added; appends three `S29 Menüs <run>` messages to alice's inbox, dated a few
// seconds apart; stores one recent search and clears the recent searches at the end. Puts theme,
// language, window size and the column back. Screenshots go to
// tests/e2e/screenshots/s29-menus-*.png, the facts to s29-menus-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { $, browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, openSettings, openView, SCREENSHOT_DIR, setSidebar, testId } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages } from "./support/testmail.mjs";

const BOB = { email: "bob@vicemail.test", password: "bob-test-pw" };
const RUN = Date.now().toString(36);
const MARK = `S29 Menüs ${RUN}`;
const MOD = process.platform === "darwin" ? "Meta" : "Control";
const SIZES = [
  { name: "900x600", width: 900, height: 600 },
  { name: "1440x900", width: 1440, height: 900 },
];
const report = { run: RUN, sizes: {}, menus: [], screenshots: [], steps: {} };
let saved = null;
const added = [];
let alice = null;
let bob = null;

function header(value) {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?utf-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

/** Three messages from people the search and the composer then suggest, seconds apart. */
function writeMessages() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s29-menus-"));
  const people = ["Bruno Baumann <bruno.baumann@example.test>", "Berta Brandt <berta.brandt@example.test>", "Bodo Bergmann <bodo.bergmann@example.test>"];
  return people.map((from, index) => {
    const file = path.join(dir, `m${String(index)}.eml`);
    fs.writeFileSync(
      file,
      [
        `Date: ${new Date(Date.now() - (index + 1) * 3000).toUTCString().replace("GMT", "+0000")}`,
        `From: ${from}`,
        "To: Alice Archer <alice@vicemail.test>",
        `Subject: ${header(`${MARK} ${String(index + 1)}`)}`,
        `Message-ID: <s29-${RUN}-${String(index)}@e2e.vicemail.test>`,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=utf-8",
        "Content-Transfer-Encoding: 8bit",
        "",
        `Hallo Alice, das ist „${MARK} ${String(index + 1)}“.`,
        "",
      ].join("\r\n"),
    );
    return file;
  });
}

async function ensureAccount(who, displayName) {
  const existing = (await coreCall("list_accounts")).find((a) => a.email === who.email);
  if (existing) return existing;
  const account = await coreCall("add_account", {
    settings: {
      email: who.email,
      displayName,
      imap: { host: SERVER.host, port: SERVER.imapsPort, security: "tls", username: who.email },
      smtp: { host: SERVER.host, port: SERVER.smtpsPort, security: "tls", username: who.email },
    },
    password: who.password,
  });
  added.push(account.id);
  return coreCall("rename_account", { accountId: account.id, name: displayName });
}

async function setTheme(theme) {
  const current = await coreCall("get_preferences");
  await coreCall("set_preferences", { preferences: { ...current, theme, language: "de" } });
  await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset.theme)) === theme, {
    timeout: 10000,
    timeoutMsg: `no ${theme} theme`,
  });
}

async function setSize(size) {
  await browser.setWindowSize(size.width, size.height);
  await browser.pause(600);
  report.sizes[size.name] = await browser.execute(() => ({ width: innerWidth, height: innerHeight }));
}

/** A DOM click on the first element of `selector` (it may be shown only on hover). */
const jsClick = (selector) =>
  browser.execute((sel) => {
    const element = document.querySelector(sel);
    if (!(element instanceof HTMLElement)) return false;
    element.click();
    return true;
  }, selector);

/** Nothing focused, no tooltip of the last trigger over the next menu. */
const blur = () =>
  browser.execute(() => {
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
  });

/**
 * The open menu's box and whether the window shows all of it: inside the window, and at its
 * corners (6 px in, past the rounding) and its middle the topmost element is the menu or a part.
 */
const menuFacts = (selector) =>
  browser.execute((sel) => {
    const menu = document.querySelector(sel);
    if (!(menu instanceof HTMLElement) || menu.hidden) return null;
    const r = menu.getBoundingClientRect();
    const view = { width: window.innerWidth, height: window.innerHeight };
    const inset = 6;
    const points = {
      topStart: [r.left + inset, r.top + inset],
      topEnd: [r.right - inset, r.top + inset],
      bottomStart: [r.left + inset, r.bottom - inset],
      bottomEnd: [r.right - inset, r.bottom - inset],
      middle: [(r.left + r.right) / 2, (r.top + r.bottom) / 2],
    };
    const hidden = [];
    const covers = {};
    for (const [name, [x, y]] of Object.entries(points)) {
      const hit = document.elementFromPoint(x, y);
      if (hit && (hit === menu || menu.contains(hit))) continue;
      hidden.push(name);
      // What lies there instead, for the report.
      covers[name] = hit ? `${hit.tagName.toLowerCase()}[${hit.closest("[data-testid]")?.getAttribute("data-testid") ?? ""}] ${String(hit.getAttribute("class") ?? "").slice(0, 80)}` : null;
    }
    return {
      box: { left: Math.round(r.left), top: Math.round(r.top), right: Math.round(r.right), bottom: Math.round(r.bottom), width: Math.round(r.width), height: Math.round(r.height) },
      view,
      inside: r.width > 0 && r.height > 0 && r.left >= 0 && r.top >= 0 && r.right <= view.width && r.bottom <= view.height,
      hidden,
      covers,
      rolls: menu.scrollHeight > menu.clientHeight + 1,
      inBody: menu.parentElement === document.body,
      side: menu.dataset.side ?? null,
    };
  }, selector);

/**
 * Opens a menu (`open`), measures it (`menu`: its selector), takes a screenshot if asked, closes it
 * (`close`, Escape by default) and records the facts under `name` and the window size.
 */
async function probe(size, name, { open, menu, close, shot }) {
  await blur();
  try {
    await open();
    await browser.waitUntil(async () => (await menuFacts(menu)) !== null, { timeout: 8000, timeoutMsg: `${name}: the menu did not open` });
    // Placed in a layout effect; one more frame for anything that follows its content.
    await browser.pause(150);
    const facts = await menuFacts(menu);
    report.menus.push({ size: size.name, name, theme: shot ? "shot" : "light", ...facts });
    if (shot) await shoot(shot);
  } catch (e) {
    report.menus.push({ size: size.name, name, inside: false, hidden: ["(not opened)"], error: String(e.message ?? e) });
  }
  if (close) await close();
  else await browser.keys(["Escape"]);
  const closed = () => browser.waitUntil(async () => (await menuFacts(menu)) === null, { timeout: 3000 }).then(() => true, () => false);
  if (!(await closed())) {
    // Escape reached nothing (a DOM click gives no focus): a press outside, as with the mouse.
    await browser.execute(() => {
      document.body.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true, pointerType: "mouse" }));
    });
    if (!(await closed())) report.notClosed = [...(report.notClosed ?? []), `${size.name} ${name}`];
  }
  await blur();
}

/** A screenshot that keeps the menu open (the shared helper blurs the focus, closing some). */
async function shoot(name) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await browser.execute(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
  await browser.pause(150);
  const file = path.join(SCREENSHOT_DIR, `${name}.png`);
  await browser.saveScreenshot(file);
  report.screenshots.push(file);
}

const menuOf = (testIdValue) => `[data-testid="${testIdValue}-menu"]`;
const OVERFLOW = '[data-testid="overflow-menu"]';

async function openAliceInbox() {
  await openView("inbox");
  await testId("card-menu").waitForExist({ timeout: 30000 });
}

/** The column's menus, the column unfolded (over the content in the small window). */
async function sidebarMenus(size, shots) {
  await openAliceInbox();
  await setSidebar(true);
  const scroll = '[data-testid="sidebar-scroll"]';
  const roll = (to) =>
    browser.execute(
      (sel, end) => {
        const area = document.querySelector(sel);
        if (area) area.scrollTop = end ? area.scrollHeight : 0;
      },
      scroll,
      to === "end",
    );
  await roll("start");
  await probe(size, "column: account alice", { open: () => jsClick(`[data-testid="account-menu-${alice.id}"]`), menu: OVERFLOW, shot: shots && `s29-menus-${size.name}-${shots}-column-account` });
  if (await $('[data-testid="sidebar-views-menu"]').isExisting()) {
    await probe(size, "column: views label", { open: () => jsClick('[data-testid="sidebar-views-menu"]'), menu: OVERFLOW });
  }
  if (await $('[data-testid^="views-row-menu-"]').isExisting()) {
    await probe(size, "column: view row", { open: () => jsClick('[data-testid^="views-row-menu-"]'), menu: OVERFLOW });
  }
  if (await $('[data-testid="unified-row-menu"]').isExisting()) {
    await probe(size, "column: unified row", { open: () => jsClick('[data-testid="unified-row-menu"]'), menu: OVERFLOW });
  }
  await roll("end");
  await browser.pause(200);
  await probe(size, "column: account bob (rolled to the end)", {
    open: async () => {
      await roll("end");
      return jsClick(`[data-testid="account-menu-${bob.id}"]`);
    },
    menu: OVERFLOW,
  });
  await probe(size, "column: last folder (rolled to the end)", {
    open: async () => {
      await roll("end");
      return browser.execute(() => {
        const all = [...document.querySelectorAll('[data-testid="sidebar-column"] [data-testid^="folder-menu-"]')];
        const last = all.at(-1);
        if (!(last instanceof HTMLElement)) return false;
        last.click();
        return true;
      });
    },
    menu: OVERFLOW,
    shot: shots && `s29-menus-${size.name}-${shots}-column-last-folder`,
  });
  // A press inside a menu of the column lying over the content keeps the column (900 px).
  const overlay = await browser.execute(() => {
    const column = document.querySelector('[data-testid="sidebar-column"]');
    return column ? getComputedStyle(column).position === "absolute" : false;
  });
  if (overlay && !shots) {
    await roll("start");
    await jsClick(`[data-testid="account-menu-${alice.id}"]`);
    await $(OVERFLOW).waitForExist({ timeout: 5000 });
    const kept = await browser.execute(() => {
      const item = document.querySelector('[data-testid="overflow-menu"] [role="menuitem"]');
      if (!(item instanceof HTMLElement)) return null;
      item.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true, pointerType: "mouse" }));
      item.focus();
      return { column: document.querySelector('[data-testid="sidebar-column"]') !== null, menu: document.querySelector('[data-testid="overflow-menu"]') !== null };
    });
    report.steps[`overlayPress${size.name}`] = kept;
    assert.deepEqual(kept, { column: true, menu: true }, "a press inside the column's menu closed the column or the menu");
    await browser.keys(["Escape"]);
    await $(OVERFLOW).waitForExist({ reverse: true, timeout: 5000 });
  }
  await roll("start");
}

/** The toolbar, the head of the list and the reading pane. */
async function mainMenus(size, shots) {
  await openAliceInbox();
  // The column over the content would lie over the list: folded in the small window.
  if (size.width < 1200) await setSidebar(false);
  else await setSidebar(true);
  await testId("card-menu").waitForExist({ timeout: 30000 });
  await probe(size, "toolbar: inbox scope", {
    open: () => jsClick('[data-testid="inbox-scope"]'),
    menu: '[data-testid="inbox-scope-choices"]',
    shot: shots && `s29-menus-${size.name}-${shots}-inbox-scope`,
  });
  await probe(size, "toolbar: view menu", { open: () => jsClick('[data-testid="list-view-menu"]'), menu: menuOf("list-view-menu") });
  await probe(size, "toolbar: list options", {
    open: () => jsClick('[data-testid="list-options"]'),
    menu: OVERFLOW,
    shot: shots && `s29-menus-${size.name}-${shots}-list-options`,
  });
  if (await $('[data-testid="action-more"]').isExisting()) {
    await probe(size, "toolbar: more actions", {
      open: () => jsClick('[data-testid="action-more"]'),
      menu: OVERFLOW,
      shot: shots && `s29-menus-${size.name}-${shots}-more-actions`,
    });
  }
  await probe(size, "reading pane: message menu", { open: () => jsClick('[data-testid="card-menu"]'), menu: OVERFLOW });
  // The quick filter's bar shows above the list; its tag chip has a choice menu.
  if (!(await $('[data-testid="quick-filter-tag"]').isExisting())) await jsClick('[data-testid="toolbar-filter"]');
  await testId("quick-filter-tag").waitForExist({ timeout: 5000 });
  await probe(size, "list: quick filter tag", { open: () => jsClick('[data-testid="quick-filter-tag"]'), menu: menuOf("quick-filter-tag") });
  await jsClick('[data-testid="toolbar-filter"]');
}

async function openComposer() {
  await openAliceInbox();
  if (size900()) await setSidebar(false);
  await jsClick('[data-testid="toolbar-compose"]');
  await testId("composer").waitForExist({ timeout: 10000 });
  await testId("composer-identity").waitForExist({ timeout: 10000 });
}
let currentWidth = 0;
const size900 = () => currentWidth < 1200;

async function discardComposer() {
  if (!(await $('[data-testid="composer"]').isExisting())) return;
  await jsClick('[data-testid="composer-discard"]');
  await $('[data-testid="composer-confirm-discard"] [data-testid="confirm-dialog-confirm"]').waitForExist({ timeout: 5000 });
  await jsClick('[data-testid="composer-confirm-discard"] [data-testid="confirm-dialog-confirm"]');
  await testId("composer").waitForExist({ reverse: true, timeout: 10000 });
}

/** The composer's menus, panels and suggestions. */
async function composerMenus(size, shots) {
  await openComposer();
  await probe(size, "composer: from", {
    open: () => jsClick('[data-testid="composer-identity"]'),
    menu: menuOf("composer-identity"),
    shot: shots && `s29-menus-${size.name}-${shots}-composer-from`,
  });
  if (await $('[data-testid="format-block"]').isExisting()) {
    await probe(size, "composer: paragraph style", { open: () => jsClick('[data-testid="format-block"]'), menu: menuOf("format-block") });
    await probe(size, "composer: more formatting", { open: () => jsClick('[data-testid="format-more"]'), menu: menuOf("format-more") });
  }
  await probe(size, "composer: send options", { open: () => jsClick('[data-testid="composer-send-later"]'), menu: menuOf("composer-send-later") });
  await probe(size, "composer: follow-up", { open: () => jsClick('[data-testid="composer-follow-up"]'), menu: menuOf("composer-follow-up") });
  await probe(size, "composer: follow-up time panel", {
    open: async () => {
      await jsClick('[data-testid="composer-follow-up"]');
      await testId("composer-follow-up-other").waitForExist({ timeout: 5000 });
      return jsClick('[data-testid="composer-follow-up-other"]');
    },
    menu: '[data-testid="composer-follow-up-panel"]',
    close: () => jsClick('[data-testid="composer-follow-up-cancel"]'),
  });
  await probe(size, "composer: options (signature)", {
    open: () => jsClick('[data-testid="composer-options"]'),
    menu: menuOf("composer-options"),
    shot: shots && `s29-menus-${size.name}-${shots}-composer-options`,
  });
  await probe(size, "composer: templates", { open: () => jsClick('[data-testid="composer-template"]'), menu: '[data-testid="composer-template-menu"]' });
  await probe(size, "composer: recipient suggestions", {
    open: async () => {
      const input = await $('[data-testid="composer-to"] [data-testid="recipient-input"]');
      await input.click();
      await input.setValue("B");
    },
    menu: '[data-testid="recipient-suggestions"]:not([hidden])',
    close: async () => {
      await browser.keys(["Escape"]);
      await browser.execute(() => {
        const input = document.querySelector('[data-testid="composer-to"] [data-testid="recipient-input"]');
        if (input instanceof HTMLInputElement) {
          const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set;
          set?.call(input, "");
          input.dispatchEvent(new Event("input", { bubbles: true }));
        }
      });
    },
  });
  if (!shots) {
    // A press inside "Von" (pointerdown, then the click) keeps the composer and picks the address.
    await jsClick('[data-testid="composer-identity"]');
    await $(menuOf("composer-identity")).waitForExist({ timeout: 5000 });
    const picked = await browser.execute(() => {
      const menu = document.querySelector('[data-testid="composer-identity-menu"]');
      const items = [...(menu?.querySelectorAll('[role="menuitemradio"]') ?? [])];
      // Stage 29, item 1 (0097): grouped by account; bob's address is there, but bob may not write.
      const other = items.find((item) => item.getAttribute("aria-checked") !== "true" && item.getAttribute("aria-disabled") !== "true");
      if (!(other instanceof HTMLElement)) return null;
      other.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, composed: true, pointerType: "mouse" }));
      const afterPress = {
        composer: document.querySelector('[data-testid="composer"]') !== null,
        menu: document.querySelector('[data-testid="composer-identity-menu"]') !== null,
      };
      other.click();
      return {
        afterPress,
        label: other.textContent,
        groups: menu ? menu.querySelectorAll('[role="group"]').length : 0,
        entries: items.length,
        disabled: items.filter((item) => item.getAttribute("aria-disabled") === "true").length,
      };
    });
    await browser.pause(300);
    const after = await browser.execute(() => ({
      composer: document.querySelector('[data-testid="composer"]') !== null,
      menu: document.querySelector('[data-testid="composer-identity-menu"]') !== null,
      chip: document.querySelector('[data-testid="composer-identity"]')?.textContent ?? null,
      focus: document.activeElement?.getAttribute("data-testid") ?? null,
    }));
    report.steps[`fromPress${size.name}`] = { picked, after };
    assert.ok(picked, "no other address in Von");
    assert.ok(picked.groups >= 2 && picked.disabled >= 1, `Von is not grouped by account: ${JSON.stringify(picked)}`);
    assert.deepEqual(picked.afterPress, { composer: true, menu: true }, "a press inside Von closed the menu or the composer");
    assert.equal(after.composer, true, "the composer closed");
    assert.equal(after.menu, false, "Von stayed open after the choice");
    assert.equal(after.focus, "composer-identity", "the focus did not go back to Von");
  }
  await discardComposer();
}

/** The search's contacts and recent searches. */
async function searchMenus(size, shots) {
  await openAliceInbox();
  if (size900()) await setSidebar(false);
  if (!(await $('[data-testid="search-input"]').isExisting())) await browser.keys([MOD, "f"]);
  const input = await testId("search-input");
  await input.waitForExist({ timeout: 5000 });
  const type = async (text) => {
    await input.click();
    await browser.execute(() => {
      const el = document.querySelector('[data-testid="search-input"]');
      if (el instanceof HTMLInputElement) el.select();
    });
    await browser.keys(["Backspace"]);
    if (text) await input.addValue(text);
  };
  await probe(size, "search: contacts", {
    open: () => type("Bruno"),
    menu: '[data-testid="search-contacts"]',
    shot: shots && `s29-menus-${size.name}-${shots}-search-contacts`,
  });
  // The field empty again: the recent searches (one stored in `before`).
  await probe(size, "search: recent", { open: () => type(""), menu: '[data-testid="search-recent"]' });
  await jsClick('[data-testid="search-close"]');
  await testId("search-input").waitForExist({ reverse: true, timeout: 5000 });
}

/** The settings search and the contacts view's export menu. */
async function settingsMenus(size, shots) {
  if (size900()) await setSidebar(false);
  await openSettings("general");
  const field = await testId("settings-search-field");
  await field.waitForExist({ timeout: 5000 });
  await probe(size, "settings: search hits", {
    open: async () => {
      await field.click();
      await field.setValue("Sig");
    },
    menu: '[data-testid="settings-search-results"]',
    shot: shots && `s29-menus-${size.name}-${shots}-settings-search`,
  });
  await openView("contacts");
  await testId("contacts-export-menu").waitForExist({ timeout: 10000 });
  await probe(size, "contacts: export", { open: () => jsClick('[data-testid="contacts-export-menu"]'), menu: OVERFLOW });
}

describe("stage 29, item 2: every menu stays inside the window", () => {
  before(async () => {
    await attach();
    saved = {
      preferences: await coreCall("get_preferences"),
      size: await browser.getWindowSize(),
      sidebar: null,
    };
    await setTheme("light");
    alice = await ensureAccount(ALICE, "Alice Archer");
    bob = await ensureAccount(BOB, "Bob Baker");
    await browser.waitUntil(
      async () => {
        const accounts = await coreCall("list_accounts");
        return accounts.length >= 2 && accounts.every((a) => a.status.state === "idle" && a.status.lastSyncAt !== null);
      },
      { timeout: 300000, interval: 500, timeoutMsg: "the first syncs did not finish" },
    );
    if (await testId("update-consent-no").isExisting()) await testId("update-consent-no").click();
    await coreCall("set_writes_enabled", { accountId: alice.id, enabled: true });
    // "Von" lists alice's addresses: two more beside her own.
    const identities = await coreCall("list_compose_identities", { accountId: alice.id });
    for (const [email, name] of [
      ["alice.arbeit@vicemail.test", "Alice Archer (Arbeit)"],
      ["a.archer@vicemail.test", "Alice Archer – Vereinsvorstand und Kassenprüfung"],
    ]) {
      if (!identities.some((i) => i.email === email)) await coreCall("add_identity", { accountId: alice.id, identity: { email, name, replyTo: null } });
    }
    await appendMessages("INBOX", writeMessages());
    // A recent search for the list under the empty search field.
    await coreCall("add_recent_search", { query: "Bruno" });
    await coreCall("retry_account", { accountId: alice.id });
    saved.sidebar = await setSidebar(true);
  });

  after(async () => {
    await browser.keys(["Escape"]).catch(() => undefined);
    await discardComposer().catch(() => undefined);
    if (saved) {
      await coreCall("set_preferences", { preferences: saved.preferences }).catch(() => undefined);
      await browser.setWindowSize(saved.size.width, saved.size.height).catch(() => undefined);
      if (saved.sidebar !== null) await setSidebar(saved.sidebar).catch(() => undefined);
    }
    for (const id of added) await coreCall("remove_account", { accountId: id }).catch((e) => console.log(`cleanup failed: ${e}`));
    await coreCall("clear_recent_searches").catch(() => undefined);
    report.csp = await cspViolations().catch(() => null);
    report.outside = report.menus.filter((m) => !m.inside || m.hidden.length > 0).map((m) => `${m.size} ${m.name}: ${JSON.stringify(m.box)} hidden ${m.hidden.join(",")}`);
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "s29-menus-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  for (const size of SIZES) {
    it(`keeps every menu inside the window at ${size.name}`, async () => {
      currentWidth = size.width;
      await setSize(size);
      await setTheme("light");
      await sidebarMenus(size, null);
      await mainMenus(size, null);
      await composerMenus(size, null);
      await searchMenus(size, null);
      await settingsMenus(size, null);
      const here = report.menus.filter((m) => m.size === size.name);
      const wrong = here.filter((m) => !m.inside || m.hidden.length > 0);
      assert.ok(here.length >= 20, `only ${String(here.length)} menus measured at ${size.name}`);
      assert.deepEqual(
        wrong.map((m) => `${m.name}: ${JSON.stringify(m.box)} in ${JSON.stringify(m.view)}, hidden at ${m.hidden.join(", ")}`),
        [],
        `menus outside the window or cut off at ${size.name}`,
      );
      // Each one closed again with Escape or a press outside.
      assert.deepEqual((report.notClosed ?? []).filter((entry) => entry.startsWith(size.name)), [], "menus that did not close");
    });
  }

  for (const size of SIZES) {
    it(`shows the menus that left the window, light and dark, at ${size.name}`, async () => {
      currentWidth = size.width;
      await setSize(size);
      for (const theme of ["light", "dark"]) {
        await setTheme(theme);
        await sidebarMenus(size, theme);
        await mainMenus(size, theme);
        await composerMenus(size, theme);
        await searchMenus(size, theme);
        await settingsMenus(size, theme);
      }
      await setTheme("light");
      const wrong = report.menus.filter((m) => m.size === size.name && (!m.inside || m.hidden.length > 0));
      assert.deepEqual(wrong.map((m) => m.name), [], `menus outside the window or cut off at ${size.name}`);
    });
  }

  it("has no CSP violation", async () => {
    assert.deepEqual(await cspViolations(), []);
  });
});
