// Stage 24, item 1 (decision 0089) in the real app against the local test server, in German,
// light and dark, at 1440×900:
// 1. alice's inbox with bundling off: rows of notifications (Auto-Submitted, a known system's
//    header, a no-reply address) and newsletters (List-Id, List-Unsubscribe) show their icon
//    before the sender and the quiet look (sender regular and muted, subject never bold, unread
//    with the dot); people's mail stays strong. Each row's name says the category.
// 2. A selected notification row in the focused list (filled accent): sender and subject keep
//    4.5:1 on the fill, the icon 3:1.
// 3. The list wide (reading pane below) as rows and as the table.
// 4. "Alle Posteingänge" with alice and bob: the same beside each account's stripe.
// 5. Bundles on: the bundle rows have the same icon and the quiet name; unfolded, their members.
// 6. Categories off: no icon, the notification's sender bold again.
//
// The core sorts every message itself (mail-content's classifier); the spec only appends mail
// with the headers that lead there. Sets up alice and bob itself and removes them at the end;
// puts the inbox settings, preferences, window size, reading pane and table back. Screenshots go
// to tests/e2e/screenshots/s24-category-*.png, the facts to s24-category-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { $, browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, hexToRgb, luminance, SCREENSHOT_DIR, setSidebar, testId } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages, appendToBob } from "./support/testmail.mjs";

const BOB = { email: "bob@vicemail.test", password: "bob-test-pw" };
const RUN = Date.now().toString(36);
const MOD = process.platform === "darwin" ? "Meta" : "Control";
const ALICE_TO = "Alice Archer <alice@vicemail.test>";
const BOB_TO = "Bob Baker <bob@vicemail.test>";
const report = { screenshots: [], steps: {}, notes: [] };
let saved = null;

/** A header value in RFC 2047 form where it is not plain ASCII. */
function header(value) {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?utf-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

function eml({ subject, from, to = ALICE_TO, headers = [], minutes }, index) {
  return [
    // Seconds, not minutes: in the full run earlier specs append mail of their own minutes before;
    // spread over minutes, the rows of this spec would interleave with theirs and fall out of the
    // rendered part of the list.
    `Date: ${new Date(Date.now() - minutes * 1000).toUTCString().replace("GMT", "+0000")}`,
    `From: ${header(from)}`,
    `To: ${to}`,
    `Subject: ${header(subject)}`,
    `Message-ID: <s24c-${RUN}-${String(index)}@e2e.vicemail.test>`,
    ...headers,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    `Hallo, das ist „${subject}“.`,
    "",
  ].join("\r\n");
}

function writeMessages(entries, offset = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s24-category-"));
  return entries.map((entry, index) => {
    const file = path.join(dir, `m${String(offset + index)}.eml`);
    fs.writeFileSync(file, eml(entry, offset + index));
    return file;
  });
}

// alice's mail of today, newest first; `kind` is what the core should make of it.
const UNREAD = [
  { kind: "person", subject: "Projektplan für Dezember", from: "Grace Hopper <grace@example.org>", minutes: 2 },
  {
    kind: "notification",
    subject: "Erinnerung: Team-Besprechung um 10:00",
    from: "Google Kalender <calendar-notification@google.com>",
    headers: ["Auto-Submitted: auto-generated"],
    minutes: 4,
  },
  {
    kind: "newsletter",
    subject: "This Week in Rust 624",
    from: "This Week in Rust <newsletter@this-week-in-rust.org>",
    headers: ["List-Id: This Week in Rust <twir.this-week-in-rust.org>", "List-Unsubscribe: <mailto:unsubscribe@this-week-in-rust.org>"],
    minutes: 6,
  },
  { kind: "notification", subject: "Dein Paket kommt heute", from: "DHL Paket <no-reply@dhl.de>", minutes: 12 },
  { kind: "person", subject: "Rechnung November", from: "Edsger Dijkstra <edsger@example.org>", minutes: 14 },
];
const READ = [
  { kind: "person", subject: "Re: Mittagessen am Freitag", from: "Ada Lovelace <ada@example.org>", minutes: 8 },
  {
    kind: "notification",
    subject: "[vice-mail] Review angefragt: Liste ruhiger (#42)",
    from: "GitHub <notifications@github.com>",
    headers: ["X-GitHub-Reason: review_requested"],
    minutes: 10,
  },
  {
    kind: "newsletter",
    subject: "Wochenrückblick: Die wichtigsten Meldungen",
    from: "heise online <newsletter@heise.de>",
    headers: ["List-Id: heise online Newsletter <wochenrueckblick.heise.de>", "List-Unsubscribe: <https://www.heise.de/newsletter/abmelden>"],
    minutes: 16,
  },
];
// bob's, newer than alice's: the unified inbox step looks at the top rows.
const BOBS = [
  { kind: "person", subject: "Vereinstreffen am Samstag", from: "Grace Hopper <grace@example.org>", to: BOB_TO, minutes: 1 },
  { kind: "notification", subject: "Deine Fahrkarte für Montag", from: "Deutsche Bahn <noreply@bahn.de>", to: BOB_TO, minutes: 3 },
];
const ALICES = [...UNREAD.map((m) => ({ ...m, unread: true })), ...READ.map((m) => ({ ...m, unread: false }))];

async function addAccount(who, displayName) {
  const added = await coreCall("add_account", {
    settings: {
      email: who.email,
      displayName,
      imap: { host: SERVER.host, port: SERVER.imapsPort, security: "tls", username: who.email },
      smtp: { host: SERVER.host, port: SERVER.smtpsPort, security: "tls", username: who.email },
    },
    password: who.password,
  });
  return coreCall("rename_account", { accountId: added.id, name: displayName });
}

async function setTheme(theme) {
  await coreCall("set_preferences", { preferences: { ...saved.preferences, theme, language: "de" } });
  await browser.waitUntil(async () => (await browser.execute(() => document.documentElement.dataset.theme)) === theme, {
    timeout: 10000,
    timeoutMsg: `no ${theme} theme`,
  });
}

async function setInboxSettings(settings) {
  await coreCall("set_inbox_settings", { settings });
  report.notes.push(`inbox settings ${JSON.stringify(settings)}`);
}

/**
 * The web view as it is, without blurring the focus first (the list's focus is what fills the
 * selection with the accent); CSS transitions are finished so the colours are the final ones.
 */
async function shot(name) {
  fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
  await browser.execute(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });
  await browser.pause(150);
  const file = path.join(SCREENSHOT_DIR, `${name}.png`);
  await browser.saveScreenshot(file);
  report.screenshots.push(file);
  return file;
}

/** Light and dark pictures of what is on screen; `keep` re-runs it after each theme switch. */
async function both(name, keep = async () => undefined) {
  for (const theme of ["light", "dark"]) {
    await setTheme(theme);
    await keep();
    await shot(`s24-category-${name}-${theme}`);
  }
  await setTheme("light");
  await keep();
}

function contrast(a, b) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The drawn facts of the message rows and bundle rows of the list. */
const listFacts = () =>
  browser.execute(() => {
    // The window is not the key window here: WebKit draws no frames for it and CSS transitions
    // (the row's background) stay on their first frame. End them, as a visible window would.
    for (const animation of document.getAnimations()) animation.finish();
    const list = document.querySelector('[data-testid="message-list"]');
    const style = (el) => (el ? getComputedStyle(el) : null);
    const ground = (el) => {
      for (let node = el; node; node = node.parentElement) {
        const colour = getComputedStyle(node).backgroundColor;
        if (colour && colour !== "rgba(0, 0, 0, 0)" && colour !== "transparent") return colour;
      }
      return getComputedStyle(document.body).backgroundColor;
    };
    const token = (name) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return {
      active: list?.hasAttribute("data-list-active") === true,
      tokens: { primary: token("--ui-text-primary"), secondary: token("--ui-text-secondary"), tertiary: token("--ui-text-tertiary") },
      rows: [...(list?.querySelectorAll('[data-testid="message-row"]') ?? [])].map((row) => {
        const sender = row.querySelector('[data-testid="row-sender"]') ?? row.querySelector('[data-testid="cell-correspondent"] span.truncate');
        const subject = row.querySelector('[data-testid="row-subject"]') ?? row.querySelector('[data-testid="cell-subject"] > span');
        const icon = row.querySelector('[data-testid="row-category"]');
        const svg = icon?.querySelector("svg") ?? null;
        const drawn = row.querySelector('[aria-hidden="true"].rounded-row, [data-testid="table-row"]');
        const box = svg?.getBoundingClientRect();
        return {
          name: row.querySelector('[data-testid="row-name"]')?.textContent ?? "",
          category: icon?.getAttribute("data-category") ?? null,
          iconTitle: icon?.getAttribute("title") ?? null,
          iconColour: svg ? style(svg).color : null,
          iconSize: box ? { width: box.width, height: box.height } : null,
          iconBeforeSender: Boolean(icon && sender && icon.compareDocumentPosition(sender) & Node.DOCUMENT_POSITION_FOLLOWING),
          senderWeight: style(sender)?.fontWeight ?? null,
          senderColour: style(sender)?.color ?? null,
          subjectWeight: style(subject)?.fontWeight ?? null,
          subjectColour: style(subject)?.color ?? null,
          ground: drawn ? ground(drawn) : null,
          dot: row.querySelector('[data-testid="row-unread-dot"]') !== null,
          selected: row.querySelector("[data-row-selected]") !== null,
          stripe: row.querySelector('[data-testid="row-account"]') !== null,
          table: row.querySelector('[data-testid="table-row"]') !== null,
        };
      }),
      bundles: [...(list?.querySelectorAll('[data-testid="bundle-row"]') ?? [])].map((bundle) => {
        const icon = bundle.querySelector('[data-testid="bundle-icon"]');
        const name = bundle.querySelector('[data-testid="bundle-name"]');
        return {
          name: bundle.querySelector('[data-testid="row-name"]')?.textContent ?? "",
          category: icon?.getAttribute("data-category") ?? null,
          iconColour: icon?.querySelector("svg") ? getComputedStyle(icon.querySelector("svg")).color : null,
          nameWeight: name ? getComputedStyle(name).fontWeight : null,
          nameColour: name ? getComputedStyle(name).color : null,
          expanded: bundle.getAttribute("data-expanded"),
        };
      }),
    };
  });

const rowOf = (facts, subject) => facts.rows.find((row) => row.name.includes(subject));

async function waitForRows(subjects, what) {
  await browser.waitUntil(async () => {
    const facts = await listFacts();
    return subjects.every((subject) => rowOf(facts, subject));
  }, { timeout: 60000, timeoutMsg: `${what}: not every message arrived` });
}

/** The look of every appended row: quiet with its icon, or strong without one. */
function checkRows(facts, messages, where) {
  const rgb = (hex) => hexToRgb(hex);
  for (const message of messages) {
    const row = rowOf(facts, message.subject);
    assert.ok(row, `${where}: no row "${message.subject}"`);
    const label = `${where}: "${message.subject}"`;
    if (message.kind === "person") {
      assert.equal(row.category, null, `${label} has a category icon`);
      assert.equal(row.senderWeight, message.unread ? "700" : "600", `${label}: sender weight ${String(row.senderWeight)}`);
      if (!row.selected) assert.equal(row.senderColour, rgb(facts.tokens.primary), `${label}: sender colour`);
      const [first, second] = row.name.split(", ");
      for (const part of [first, second]) assert.ok(!["Benachrichtigung", "Newsletter"].includes(part ?? ""), `${label}: name ${row.name}`);
    } else {
      assert.equal(row.category, message.kind, `${label}: category ${String(row.category)}`);
      assert.ok(row.iconBeforeSender, `${label}: the icon is not before the sender`);
      assert.ok(row.iconSize && Math.abs(row.iconSize.width - 16) < 1.5, `${label}: icon ${JSON.stringify(row.iconSize)}`);
      assert.equal(row.senderWeight, "400", `${label}: sender weight ${String(row.senderWeight)}`);
      assert.equal(row.subjectWeight, "400", `${label}: subject weight ${String(row.subjectWeight)}`);
      if (!row.selected) {
        assert.equal(row.senderColour, rgb(facts.tokens.secondary), `${label}: sender colour`);
        assert.equal(row.subjectColour, rgb(message.unread ? facts.tokens.primary : facts.tokens.secondary), `${label}: subject colour`);
        assert.equal(row.iconColour, rgb(facts.tokens.tertiary), `${label}: icon colour`);
      }
      const word = message.kind === "notification" ? "Benachrichtigung" : "Newsletter";
      assert.equal(row.iconTitle, word);
      const start = message.unread ? `Ungelesen, ${word}, ` : `${word}, `;
      assert.ok(row.name.startsWith(start), `${label}: name ${row.name}`);
    }
    if (message.unread && !row.selected) assert.ok(row.dot, `${label}: no unread dot`);
    if (!message.unread) assert.ok(!row.dot, `${label}: a dot on a read row`);
  }
}

async function openAliceInbox() {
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
}

async function paletteCommand(label) {
  await browser.keys([MOD, "k"]);
  await testId("command-palette").waitForExist();
  await browser.keys([...label]);
  await browser.keys("Enter");
  await testId("command-palette").waitForExist({ reverse: true });
}

/** Selects the row of `subject` and gives the list the focus: the selection is filled then. */
async function selectFocused(subject) {
  await browser.execute((wanted) => {
    const list = document.querySelector('[data-testid="message-list"]');
    const row = [...list.querySelectorAll('[data-testid="message-row"]')].find((r) => r.querySelector('[data-testid="row-name"]')?.textContent?.includes(wanted));
    // A press focuses the list and its click selects the row (MessageList), as with the mouse.
    row?.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    list.focus();
    row?.click();
  }, subject);
  await browser.waitUntil(async () => {
    const facts = await listFacts();
    return facts.active && rowOf(facts, subject)?.selected === true;
  }, { timeout: 10000, timeoutMsg: `"${subject}" is not selected in the focused list` });
}

describe("stage 24, item 1: notifications and newsletters apart from people's mail", () => {
  before(async () => {
    await attach();
    saved = {
      preferences: await coreCall("get_preferences"),
      inbox: await coreCall("get_inbox_settings"),
      layout: await coreCall("get_window_layout"),
      table: await coreCall("get_list_table"),
      size: await browser.getWindowSize(),
    };
    await coreCall("set_preferences", { preferences: { ...saved.preferences, theme: "light", language: "de" } });
    await browser.setWindowSize(1440, 900);
    const alice = await addAccount(ALICE, "Alice Archer");
    const bob = await addAccount(BOB, "Bob Baker");
    await browser.waitUntil(
      async () => {
        const accounts = await coreCall("list_accounts");
        return accounts.length === 2 && accounts.every((a) => a.status.state === "idle" && a.status.lastSyncAt !== null);
      },
      { timeout: 300000, interval: 500, timeoutMsg: "the first syncs did not finish" },
    );
    if (await testId("update-consent-no").isExisting()) await testId("update-consent-no").click();
    await coreCall("set_reading_preferences", { preferences: { markReadOnOpen: "never" } });
    // One row per message of the categories: bundling off for the first steps.
    await setInboxSettings({ categories: true, bundleNotifications: false, bundleNewsletters: false });
    await appendMessages("INBOX", writeMessages(UNREAD));
    await appendMessages("INBOX", writeMessages(READ, UNREAD.length), { seen: true });
    await appendToBob(writeMessages(BOBS, 100));
    await coreCall("retry_account", { accountId: alice.id });
    await coreCall("retry_account", { accountId: bob.id });
    await setSidebar(true);
  });

  after(async () => {
    await browser.keys(["Escape"]).catch(() => undefined);
    if (saved) {
      await coreCall("set_inbox_settings", { settings: saved.inbox }).catch(() => undefined);
      await coreCall("set_list_table", { settings: saved.table }).catch(() => undefined);
      await coreCall("set_window_layout", { layout: saved.layout }).catch(() => undefined);
      await coreCall("set_preferences", { preferences: saved.preferences }).catch(() => undefined);
      await browser.setWindowSize(saved.size.width, saved.size.height).catch(() => undefined);
    }
    await setSidebar(false).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    report.csp = await cspViolations().catch(() => null);
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "s24-category-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  it("1: shows notifications and newsletters quiet with their icon in alice's inbox, people strong", async () => {
    await openAliceInbox();
    await waitForRows(ALICES.map((m) => m.subject), "alice's inbox");
    // The settings answered and the rows took their look.
    await browser.waitUntil(async () => (await listFacts()).rows.some((row) => row.category !== null), {
      timeout: 20000,
      timeoutMsg: "no row with a category icon",
    });
    const facts = await listFacts();
    report.steps.inbox = { tokens: facts.tokens, rows: facts.rows.slice(0, ALICES.length + 1) };
    checkRows(facts, ALICES, "inbox");
    await both("inbox");
    checkRows(await listFacts(), ALICES, "inbox after the theme switches");
  });

  it("2: keeps the contrast of a selected notification row in the focused list (filled accent)", async () => {
    const subject = "Erinnerung: Team-Besprechung um 10:00";
    await selectFocused(subject);
    const measure = async (theme) => {
      const facts = await listFacts();
      const row = rowOf(facts, subject);
      assert.ok(row?.selected, "the notification row is not selected");
      assert.equal(row.category, "notification");
      const result = {
        theme,
        ground: row.ground,
        sender: contrast(row.senderColour, row.ground),
        subject: contrast(row.subjectColour, row.ground),
        icon: contrast(row.iconColour, row.ground),
      };
      report.steps[`selected-${theme}`] = result;
      assert.ok(result.sender >= 4.5, `sender ${result.sender.toFixed(2)}:1 on the fill (${theme})`);
      assert.ok(result.subject >= 4.5, `subject ${result.subject.toFixed(2)}:1 on the fill (${theme})`);
      assert.ok(result.icon >= 3, `icon ${result.icon.toFixed(2)}:1 on the fill (${theme})`);
    };
    for (const theme of ["light", "dark"]) {
      await setTheme(theme);
      await selectFocused(subject);
      await measure(theme);
      await shot(`s24-category-selected-${theme}`);
    }
    await setTheme("light");
  });

  it("3: the wide list as rows and as the table", async () => {
    await paletteCommand("Lesebereich unter der Liste anzeigen");
    await browser.waitUntil(async () => (await listFacts()).rows.some((row) => row.category !== null), { timeoutMsg: "no rows" });
    checkRows(await listFacts(), ALICES, "wide rows");
    await both("wide");
    await testId("list-view-menu").click();
    await testId("list-view-menu-menu").waitForExist({ timeout: 5000 });
    await testId("presentation-table").click();
    await testId("table-header").waitForExist({ timeout: 10000 });
    await browser.waitUntil(async () => (await listFacts()).rows.some((row) => row.table && row.category !== null), { timeoutMsg: "no table rows" });
    const facts = await listFacts();
    report.steps.table = facts.rows.slice(0, 4);
    checkRows(facts, ALICES, "table");
    await both("table");
    await testId("list-view-menu").click();
    await testId("list-view-menu-menu").waitForExist({ timeout: 5000 });
    await testId("presentation-rows").click();
    await testId("table-header").waitForExist({ reverse: true, timeout: 10000 });
    await paletteCommand("Lesebereich rechts anzeigen");
  });

  it("4: the same in Alle Posteingänge, beside each account's stripe", async () => {
    const unified = await $('[data-testid="unified-all"]');
    await unified.waitForExist({ timeout: 20000 });
    await unified.click();
    await browser.waitUntil(async () => (await unified.getAttribute("aria-current")) === "page", { timeoutMsg: "the unified inbox did not open" });
    const bobs = BOBS.map((m) => ({ ...m, unread: true }));
    await waitForRows([...bobs, ...ALICES].map((m) => m.subject), "the unified inbox");
    const facts = await listFacts();
    report.steps.unified = facts.rows.slice(0, 6);
    checkRows(facts, [...bobs, ...ALICES], "unified");
    for (const message of [...bobs, ...ALICES]) assert.ok(rowOf(facts, message.subject)?.stripe, `no account stripe on "${message.subject}"`);
    await both("unified");
  });

  it("5: the bundle rows have the same icon and quiet name, and so do their members", async () => {
    await setInboxSettings({ categories: true, bundleNotifications: true, bundleNewsletters: true });
    await openAliceInbox();
    await browser.waitUntil(async () => (await listFacts()).bundles.length >= 2, { timeout: 20000, timeoutMsg: "no bundle rows" });
    let facts = await listFacts();
    report.steps.bundles = facts.bundles;
    for (const category of ["notification", "newsletter"]) {
      const bundle = facts.bundles.find((b) => b.category === category);
      assert.ok(bundle, `no ${category} bundle: ${JSON.stringify(facts.bundles)}`);
      assert.equal(bundle.nameWeight, "400", `${category} bundle name weight`);
      assert.equal(bundle.nameColour, hexToRgb(facts.tokens.secondary), `${category} bundle name colour`);
      assert.equal(bundle.iconColour, hexToRgb(facts.tokens.tertiary), `${category} bundle icon colour`);
    }
    // People's mail beside the bundles stays strong.
    checkRows(facts, ALICES.filter((m) => m.kind === "person"), "beside the bundles");
    await both("bundles");
    // Unfolded: its members are quiet rows with the icon.
    await browser.execute(() => document.querySelector('[data-testid="bundle-row"]')?.closest('[role="option"], [role="treeitem"]')?.click());
    await browser.waitUntil(async () => (await listFacts()).bundles.some((b) => b.expanded === "true"), { timeoutMsg: "the bundle did not unfold" });
    facts = await listFacts();
    const open = facts.bundles.find((b) => b.expanded === "true");
    const members = ALICES.filter((m) => m.kind === open.category);
    await waitForRows(members.map((m) => m.subject), "the unfolded bundle");
    checkRows(await listFacts(), members, "unfolded bundle");
    await both("bundle-open");
  });

  it("6: with categories off nothing is quiet and no icon shows", async () => {
    await setInboxSettings({ categories: false, bundleNotifications: true, bundleNewsletters: true });
    await browser.waitUntil(async () => {
      const facts = await listFacts();
      return facts.bundles.length === 0 && facts.rows.length > 0 && facts.rows.every((row) => row.category === null);
    }, { timeout: 20000, timeoutMsg: "icons or bundles stayed with categories off" });
    const facts = await listFacts();
    const note = rowOf(facts, "Erinnerung: Team-Besprechung um 10:00");
    assert.ok(note, "the notification is not in the list");
    assert.equal(note.senderWeight, "700");
    assert.ok(note.name.startsWith("Ungelesen, Google Kalender, "), note.name);
    report.steps.off = note;
    await shot("s24-category-off-light");
    await setInboxSettings(saved.inbox);
    assert.deepEqual(await cspViolations(), []);
  });
});
