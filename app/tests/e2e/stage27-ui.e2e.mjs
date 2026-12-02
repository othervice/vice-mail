// Stage 27, items 1, 2 and 4 (decision 0093) in the real app against the local test server, in
// German at 1440×900:
// 1. "Posteingang sortieren" off: the reading pane shows no "In … · Warum hier?" chip, in the main
//    window and in a message window of its own; switched on, the chip comes back without opening
//    the message again; off again, it goes. Screenshots of the reading pane with sorting off,
//    light and dark.
// 2. The contact panel's X ("Kontaktspalte ausblenden"): hovered by a real mouse move (hover
//    colour and tooltip), screenshots light and dark; a real click closes the panel and the core
//    stores the layout; with the keyboard focus on the X, its activation closes it and the focus
//    lands on the toolbar's toggle; after a reload the panel stays closed; the toggle brings it back.
// 3. The new-mail popup: over the card's text the hand and a light tint that give way over a
//    button (real mouse moves); a real click on the card's subject opens the message in the main
//    window; a real click on a deleted card's text opens nothing.
// Sets up and removes alice itself; appends one message to her inbox and delivers two.
// Screenshots go to tests/e2e/screenshots/s27-*.png, the facts to s27-ui-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, invoke, openView, screenshot, SCREENSHOT_DIR, testId } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages, deliverMail } from "./support/testmail.mjs";

const POPUP = "new-mail-popup";
const RUN = Date.now().toString(36);
const SUBJECT = `Neue Funktionen in deinem Konto ${RUN}`;
const report = { screenshots: [], steps: {} };
let main = null;
let account = null;
let saved = null;

function writeEml() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "vicemail-s27-"));
  const file = path.join(dir, "novazone.eml");
  const date = new Date().toUTCString();
  fs.writeFileSync(
    file,
    [
      `Date: ${date}`,
      'From: "Novazone" <contact@novazone.com>',
      "To: Alice Archer <alice@vicemail.test>",
      `Subject: ${SUBJECT}`,
      `Message-ID: <s27.${RUN}@novazone.com>`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "Content-Transfer-Encoding: 8bit",
      "",
      "Hallo Alice,",
      "",
      "ab heute findest du in deinem Konto drei neue Funktionen. Schau gern vorbei.",
      "",
      "Viele Grüße",
      "dein Novazone-Team",
      "",
    ].join("\r\n"),
  );
  return file;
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

/** The chip as the reader sees it: its text, or null without a chip. */
const chip = () => browser.execute(() => document.querySelector('[data-testid="category-current"]')?.textContent ?? null);

async function setSorting(categories) {
  const settings = await coreCall("get_inbox_settings");
  await coreCall("set_inbox_settings", { settings: { ...settings, categories } });
}

/** One real mouse event (`e2e_native_mouse_event`: an NSEvent handed to the WKWebView). */
async function mouse(kind, point) {
  const viewportHeight = await browser.execute(() => innerHeight);
  return coreCall("e2e_native_mouse_event", { kind, x: point.x, y: point.y, viewportHeight });
}

/** A real click (down and up) at a point of the current window's viewport. */
async function click(point) {
  const viewportHeight = await browser.execute(() => innerHeight);
  return coreCall("e2e_native_mouse", { x: point.x, y: point.y, viewportHeight });
}

/** The centre of the first element matching `selector`, or null. */
const centre = (selector) =>
  browser.execute((s) => {
    const element = document.querySelector(s);
    if (!element) return null;
    const r = element.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }, selector);

const settle = () =>
  browser.execute(() => {
    for (const animation of document.getAnimations()) animation.finish();
  });

/**
 * The app's hover colours sit in `@media (hover: hover)` (Tailwind's `hover:`). A machine that
 * reports no pointer able to hover (the test Mac without a mouse attached) never applies them,
 * although WebKit tracks `:hover` from the real mouse events: then the page's own `:hover` rules
 * are copied out of that condition, so the check and the picture show what a mouse user sees.
 * Says which it was.
 */
const liftHoverRules = () =>
  browser.execute(() => {
    if (matchMedia("(hover: hover)").matches) return "the system reports a pointer that hovers";
    let lifted = 0;
    for (const sheet of [...document.styleSheets]) {
      const walk = (rules) => {
        for (const rule of [...rules]) {
          if (rule instanceof CSSMediaRule && /hover\s*:\s*hover/.test(rule.media.mediaText)) {
            for (const inner of [...rule.cssRules]) {
              sheet.insertRule(inner.cssText, sheet.cssRules.length);
              lifted += 1;
            }
          } else if ("cssRules" in rule) walk(rule.cssRules);
        }
      };
      walk(sheet.cssRules);
    }
    return `no pointer that hovers reported: ${String(lifted)} :hover rules lifted out of @media (hover: hover)`;
  });

/** A style rule anywhere in the page's sheets (layers and media included) whose selector has `part`. */
const ruleWith = (part) =>
  browser.execute((wanted) => {
    const find = (rules) => {
      for (const rule of [...rules]) {
        if (rule instanceof CSSStyleRule && rule.selectorText.includes(wanted)) return rule.cssText;
        if ("cssRules" in rule) {
          const inner = find(rule.cssRules);
          if (inner) return inner;
        }
      }
      return null;
    };
    for (const sheet of [...document.styleSheets]) {
      const found = find(sheet.cssRules);
      if (found) return found;
    }
    return null;
  }, part);

async function shot(name) {
  const file = await screenshot(name);
  report.screenshots.push(file);
  return file;
}

// ---- The popup (as new-mail-popup.e2e.mjs drives it) ----

const handles = () => browser.getWindowHandles();

async function toPopup(timeout = 90000) {
  await browser.waitUntil(async () => (await handles()).includes(POPUP), { timeout, interval: 250, timeoutMsg: "the popup did not open" });
  await browser.switchToWindow(POPUP);
  await testId("popup-card").waitForExist({ timeout: 20000 });
}

/** The pointer on the popup (a pointer event in its page): it does not hide itself meanwhile. */
async function pointerOnPopup() {
  await browser.execute(() => {
    document
      .querySelector('[data-testid="popup-root"]')
      ?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true, pointerType: "mouse" }));
  });
}

const cardSelector = (id, inner = "") => `[data-testid="popup-card"][data-message-id="${id}"]${inner ? ` ${inner}` : ""}`;

async function cardIdOf(subject, timeout = 60000) {
  let id = null;
  await browser.waitUntil(
    async () => {
      id = await browser.execute((s) => {
        const card = [...document.querySelectorAll('[data-testid="popup-card"]')].find(
          (c) => c.querySelector('[data-testid="popup-subject"]')?.textContent === s || c.textContent.includes(s),
        );
        return card ? Number(card.getAttribute("data-message-id")) : null;
      }, subject);
      return id !== null;
    },
    { timeout, interval: 250, timeoutMsg: `no card for ${subject}` },
  );
  return id;
}

/** A real click into the popup's window, which never is key; it may close with the click. */
async function popupClick(selector, { closes = false } = {}) {
  const point = await centre(selector);
  assert.ok(point, `nothing at ${selector}`);
  try {
    return await click(point);
  } catch (e) {
    if (closes && /no such window|No window could be found|Channel closed/i.test(String(e.message ?? e))) return "the popup closed";
    throw e;
  }
}

/** Closes whatever the popup still shows (from its own window, with its own command). */
async function dismissPopup() {
  if (!(await handles()).includes(POPUP)) return;
  await browser.switchToWindow(POPUP);
  await invoke("dismiss_popup", { messageId: null });
  await browser.switchToWindow(main);
  await browser.waitUntil(async () => !(await handles()).includes(POPUP), { timeout: 10000, timeoutMsg: "the popup stayed" });
}

const cardFacts = (id) =>
  browser.execute((selector) => {
    const card = document.querySelector(selector);
    if (!card) return null;
    const style = getComputedStyle(card);
    const read = card.querySelector('[data-testid="popup-read"]');
    return {
      deleted: card.hasAttribute("data-deleted"),
      hovered: card.matches(":hover"),
      cursor: style.cursor,
      background: style.backgroundColor,
      readCursor: read ? getComputedStyle(read).cursor : null,
    };
  }, cardSelector(id));

const TRANSPARENT = "rgba(0, 0, 0, 0)";

describe("stage 27: the category hint, the contact panel's X and the whole popup card", () => {
  before(async () => {
    await attach();
    main = await browser.getWindowHandle();
    saved = {
      preferences: await coreCall("get_preferences"),
      inbox: await coreCall("get_inbox_settings"),
      size: await browser.getWindowSize(),
    };
    await setTheme("light");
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
    await coreCall("set_reading_preferences", { preferences: { markReadOnOpen: "never" } });
    // Stored as read: no popup for it.
    await appendMessages("INBOX", [writeEml()], { seen: true });
    await coreCall("retry_account", { accountId: account.id });
    await dismissUpdateQuestion();
  });

  after(async () => {
    await browser.switchToWindow(main).catch(() => undefined);
    for (const handle of await handles().catch(() => [])) {
      if (handle === main || handle === POPUP) continue;
      await browser.switchToWindow(handle).catch(() => undefined);
      await browser.closeWindow().catch(() => undefined);
    }
    await browser.switchToWindow(main).catch(() => undefined);
    await dismissPopup().catch(() => undefined);
    if (saved) {
      await coreCall("set_inbox_settings", { settings: saved.inbox }).catch(() => undefined);
      await coreCall("set_preferences", { preferences: saved.preferences }).catch(() => undefined);
      await browser.setWindowSize(saved.size.width, saved.size.height).catch(() => undefined);
    }
    // The other specs measure the window without the contact panel (support/app.mjs).
    const layout = await coreCall("get_window_layout").catch(() => null);
    if (layout?.contactPanel) await coreCall("set_window_layout", { layout: { ...layout, contactPanel: false } }).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "s27-ui-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify(report, null, 2)}\n`);
  });

  it("1: no “Warum hier?” while sorting is off, in the main window and a message window; back once it is on", async () => {
    await setSorting(true);
    await openRow(SUBJECT);
    // On (the default): the chip is there.
    await testId("category-panel").waitForExist({ timeout: 20000 });
    report.steps.chipOn = await chip();
    assert.match(report.steps.chipOn ?? "", /^(In |Noch nicht eingeordnet)/);

    // Off (here through the core, as another window or device would): it goes without reopening.
    await setSorting(false);
    await testId("category-panel").waitForExist({ reverse: true, timeout: 10000 });
    // Opened again with sorting off: still none, also not for a moment later.
    await openView("sent").catch(() => undefined);
    await openRow(SUBJECT);
    await browser.pause(1500);
    assert.equal(await chip(), null, "a chip with sorting off");
    assert.equal(await testId("category-why").isExisting(), false);
    report.steps.chipOff = "none";
    for (const theme of ["light", "dark"]) {
      await setTheme(theme);
      await settle();
      await shot(`s27-reading-sorting-off-${theme}`);
    }
    await setTheme("light");

    // A message window shows the same message the same way.
    const [message] = (await coreCall("list_messages", { mailboxId: (await coreCall("list_mailboxes", { accountId: account.id })).find((m) => m.role === "inbox").id, cursor: null, limit: 20 })).items.filter(
      (item) => item.subject === SUBJECT,
    );
    assert.ok(message, "the appended message is in the inbox");
    await coreCall("open_message_window", { accountId: account.id, messageId: message.id });
    let windowHandle = null;
    await browser.waitUntil(
      async () => {
        for (const handle of await handles()) {
          if (handle === main || handle === POPUP) continue;
          await browser.switchToWindow(handle);
          if (new URLSearchParams(await browser.execute(() => window.location.search)).get("window") === "message") {
            windowHandle = handle;
            return true;
          }
        }
        return false;
      },
      { timeout: 15000, timeoutMsg: "no message window" },
    );
    await testId("message-card").waitForExist({ timeout: 20000 });
    await browser.pause(1000);
    assert.equal(await chip(), null, "a chip in the message window with sorting off");
    // Switched on, the message window hears it too.
    await setSorting(true);
    await testId("category-panel").waitForExist({ timeout: 10000 });
    report.steps.chipWindowOn = await chip();
    await setSorting(false);
    await testId("category-panel").waitForExist({ reverse: true, timeout: 10000 });
    report.steps.chipWindowOff = "none";
    await browser.closeWindow();
    assert.ok(windowHandle);
    await browser.switchToWindow(main);

    // And in the main window, on again without opening the message again.
    await setSorting(true);
    await testId("category-panel").waitForExist({ timeout: 10000 });
    assert.deepEqual(await cspViolations(), [], "no CSP violation");
  });

  it("2: the contact panel's X closes it like the toolbar's toggle; it stays closed after a reload", async () => {
    await openRow(SUBJECT);
    const toggle = testId("toolbar-contact-panel");
    if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
    await testId("contact-panel").waitForExist({ timeout: 10000 });
    await browser.waitUntil(async () => (await testId("contact-panel-name").isExisting()) && (await testId("contact-panel-name").getText()) === "Novazone", {
      timeoutMsg: "the panel does not show Novazone",
    });
    const close = '[data-testid="contact-panel-close"]';
    const facts = () =>
      browser.execute((selector) => {
        const button = document.querySelector(selector);
        const name = document.querySelector('[data-testid="contact-panel-name"]');
        const panel = document.querySelector('[data-testid="contact-panel"]');
        if (!button || !name || !panel) return null;
        const b = button.getBoundingClientRect();
        const n = name.getBoundingClientRect();
        const p = panel.getBoundingClientRect();
        const icon = button.querySelector("svg")?.getBoundingClientRect();
        return {
          label: button.getAttribute("aria-label"),
          hovered: button.matches(":hover"),
          size: [Math.round(b.width), Math.round(b.height)],
          centreOffsetFromNameLine: Math.round((b.top + b.height / 2 - (n.top + 12)) * 10) / 10,
          iconRightInset: icon ? Math.round((p.right - icon.right) * 10) / 10 : null,
          colour: getComputedStyle(button).color,
          background: getComputedStyle(button).backgroundColor,
        };
      }, close);
    const resting = await facts();
    report.steps.closeResting = resting;
    assert.equal(resting.label, "Kontaktspalte ausblenden");
    assert.deepEqual(resting.size, [28, 28]);
    assert.ok(Math.abs(resting.centreOffsetFromNameLine) <= 1, `the X is not centred on the name's line: ${JSON.stringify(resting)}`);
    assert.ok(Math.abs(resting.iconRightInset - 20) <= 1, `the X's symbol is not flush with the content: ${JSON.stringify(resting)}`);

    // Hovered by a real mouse move: the hover colour and the tooltip.
    report.steps.hoverMedia = await liftHoverRules();
    for (const theme of ["light", "dark"]) {
      await setTheme(theme);
      await mouse("move", { x: 2, y: 450 });
      await mouse("move", await centre(close));
      await browser.waitUntil(async () => (await facts()).hovered, { timeout: 5000, timeoutMsg: "the X is not hovered" });
      // Transitions finished first: a window that is not key may get no animation frames here.
      await browser.waitUntil(async () => {
        await settle();
        return (await facts()).background !== TRANSPARENT;
      }, { timeout: 5000, timeoutMsg: "no hover colour on the X" });
      await browser
        .waitUntil(async () => browser.execute(() => document.querySelector('[data-radix-popper-content-wrapper]')?.textContent ?? ""), {
          timeout: 3000,
        })
        .catch(() => undefined);
      await settle();
      report.steps[`closeHovered-${theme}`] = await facts();
      report.steps[`closeTooltip-${theme}`] = await browser.execute(() => document.querySelector("[data-radix-popper-content-wrapper]")?.textContent ?? null);
      // `screenshot` blurs the focus first; the hover stays.
      await shot(`s27-contact-panel-x-hover-${theme}`);
    }
    await mouse("move", { x: 2, y: 450 });
    await setTheme("light");

    // A real click closes it; the core stores the layout.
    report.steps.closeClick = await click(await centre(close));
    await testId("contact-panel").waitForExist({ reverse: true, timeout: 5000 });
    // (A click does not focus a button in WebKit on macOS: the focus stays where it was.)
    report.steps.focusAfterClick = await browser.execute(
      () => document.activeElement?.closest("[data-testid]")?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null,
    );
    assert.equal(await toggle.getAttribute("aria-expanded"), "false");
    await browser.waitUntil(async () => (await coreCall("get_window_layout")).contactPanel === false, { timeoutMsg: "the layout kept the panel" });

    // From the keyboard: the focus on the X, then its activation; the focus lands on the
    // toolbar's toggle. The embedded WebDriver's Enter does not activate a focused button (it
    // performs no default action for it), so the activation Enter would cause, a click on the
    // focused button, is done in the page.
    await toggle.click();
    await testId("contact-panel").waitForExist({ timeout: 5000 });
    await testId("contact-panel-close").waitForExist({ timeout: 5000 });
    report.steps.focusOnX = await browser.execute((selector) => {
      const button = document.querySelector(selector);
      button?.focus();
      const focused = document.activeElement === button;
      button?.click();
      return focused;
    }, close);
    assert.equal(report.steps.focusOnX, true, "the X did not take the focus");
    await testId("contact-panel").waitForExist({ reverse: true, timeout: 5000 });
    report.steps.focusAfterEnter = await browser.execute(() => document.activeElement?.getAttribute("data-testid") ?? document.activeElement?.tagName ?? null);
    assert.equal(report.steps.focusAfterEnter, "toolbar-contact-panel", "the keyboard focus is not on the toolbar's toggle");

    // After a reload (the page reads the stored layout at its start) it stays closed.
    await browser.execute(() => {
      window.location.reload();
    });
    await browser.pause(2000);
    await testId("rail-settings").waitForExist({ timeout: 20000 });
    await openRow(SUBJECT);
    await browser.pause(500);
    assert.equal(await testId("contact-panel").isExisting(), false, "the panel came back after the reload");
    assert.equal(await testId("toolbar-contact-panel").getAttribute("aria-expanded"), "false");
    assert.equal((await coreCall("get_window_layout")).contactPanel, false);
    report.steps.afterReload = "closed";
    // The toggle brings it back, and it can be closed again for the other specs.
    await testId("toolbar-contact-panel").click();
    await testId("contact-panel").waitForExist({ timeout: 5000 });
    await testId("contact-panel-close").click();
    await testId("contact-panel").waitForExist({ reverse: true, timeout: 5000 });
  });

  it("3: a click anywhere on the popup card opens the message; a deleted card opens nothing", async () => {
    await dismissPopup();
    const subject = `Popup-Karte ${RUN}`;
    await deliverMail(subject);
    await toPopup();
    await pointerOnPopup();
    const id = await cardIdOf(subject);
    // The hand over the card, the arrow over its buttons (no pointer needed for that).
    const resting = await cardFacts(id);
    assert.equal(resting.cursor, "pointer");
    assert.equal(resting.readCursor, "default");
    assert.equal(resting.background, TRANSPARENT);
    // The tint: the rule is in the page's styles, and with a hover the card shows it.
    report.steps.tintRule = await ruleWith(":has(button:hover)");
    assert.match(report.steps.tintRule ?? "", /:hover:not\(:has\(button:hover\)\).*background-color/);
    report.steps.popupHoverMedia = await liftHoverRules();
    // A real mouse move over the subject, then over Read. The popup's window never is key: where
    // WebKit takes no hover from it here, the report says so and the tint stays unobserved.
    await mouse("move", await centre(cardSelector(id, '[data-testid="popup-subject"]')));
    const hovered = await browser
      .waitUntil(async () => (await cardFacts(id)).hovered, { timeout: 3000 })
      .then(() => true)
      .catch(() => false);
    if (hovered) {
      await browser.waitUntil(async () => {
        await settle();
        return (await cardFacts(id)).background !== TRANSPARENT;
      }, { timeout: 5000, timeoutMsg: "no tint over the card" });
      const overText = await cardFacts(id);
      await settle();
      await shot("s27-popup-card-hover-light");
      await mouse("move", await centre(cardSelector(id, '[data-testid="popup-read"]')));
      await browser.waitUntil(async () => {
        await settle();
        return (await cardFacts(id)).background === TRANSPARENT;
      }, { timeout: 5000, timeoutMsg: "the tint stayed over Read" });
      report.steps.popupHover = { overText, overButton: await cardFacts(id) };
    } else {
      report.steps.popupHover = "no :hover from a synthetic move in the never-key popup window here";
    }

    // A real click on the subject (the first click into a window that never is key).
    report.steps.popupClick = await popupClick(cardSelector(id, '[data-testid="popup-subject"]'), { closes: true });
    await browser.waitUntil(async () => !(await handles()).includes(POPUP) || (await browser.execute((s) => !document.querySelector(s), cardSelector(id)).catch(() => true)), {
      timeout: 10000,
      timeoutMsg: "the card stayed after the click",
    });
    await browser.switchToWindow(main);
    await browser.waitUntil(
      async () => (await browser.execute(() => document.querySelector('[data-testid="reading-subject"]')?.textContent ?? "")) === subject,
      { timeout: 20000, timeoutMsg: "the main window does not show the message" },
    );
    report.steps.popupOpened = subject;

    // A deleted card: a click on its text opens nothing.
    await dismissPopup();
    await coreCall("set_writes_enabled", { accountId: account.id, enabled: true });
    const gone = `Popup-Karte gelöscht ${RUN}`;
    await deliverMail(gone);
    await toPopup();
    await pointerOnPopup();
    const goneId = await cardIdOf(gone);
    await popupClick(cardSelector(goneId, '[data-testid="popup-delete"]'));
    await browser.waitUntil(async () => (await cardFacts(goneId))?.deleted === true, { timeout: 10000, timeoutMsg: "the card was not deleted" });
    await pointerOnPopup();
    const deletedFacts = await cardFacts(goneId);
    await popupClick(cardSelector(goneId, '[data-testid="popup-deleted"]'));
    await browser.pause(1500);
    assert.ok((await handles()).includes(POPUP), "the popup closed after a click on a deleted card");
    assert.equal((await cardFacts(goneId))?.deleted, true, "the deleted card changed");
    report.steps.deletedCard = { ...deletedFacts, afterClick: "still deleted, popup open" };
    assert.notEqual(deletedFacts.cursor, "pointer");
    await browser.switchToWindow(main);
    const shown = await browser.execute(() => document.querySelector('[data-testid="reading-subject"]')?.textContent ?? "");
    assert.notEqual(shown, gone, "the deleted message opened");
    await browser.switchToWindow(POPUP);
    await popupClick(cardSelector(goneId, '[data-testid="popup-close"]'), { closes: true });
    await browser.switchToWindow(main);
    await browser.waitUntil(async () => !(await handles()).includes(POPUP), { timeout: 10000, timeoutMsg: "the popup stayed after Close" });
  });
});
