// Stage 27, item 3, in the real app against the local test server: a draft in an unfolded
// conversation can be deleted from the trash of its hover bar, like in the Drafts folder.
// 1. alice (writes allowed) gets a message in her INBOX and answers it: the app's own draft goes to
//    her Drafts folder on the server and becomes the conversation's second message.
// 2. In alice's inbox the conversation unfolds; the draft's child row says "in Drafts". Hovering it
//    (a real mouse move) shows its quick actions; a click on the trash (real mouse down and up)
//    moves the draft to the trash, on the server too, with the notice "Moved to the trash"; the
//    child row now says "in Trash" (decision 0049: a deleted message stays part of its
//    conversation, in its new folder). "Undo" brings it back to Drafts, on the server too.
// 3. The same in "All inboxes" (alice and bob, bob read-only): before stage 27 the click did
//    nothing there (decision 0065: only the listed folders had an action controller).
// 4. No CSP violation.
//
// Sets up its own accounts (alice writable, bob read-only) and removes them at the end; appends an
// `S27 draft <run>` message to alice's INBOX. The facts go to tests/e2e/screenshots/
// s27-draft-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { $, browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, SCREENSHOT_DIR, setConversations, setSidebar } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages, folderCount, serverFolders } from "./support/testmail.mjs";

const BOB = { email: "bob@vicemail.test", password: "bob-test-pw" };
const RUN = Date.now().toString(36);
const MARK = `S27 draft ${RUN}`;
const ANSWER = `Draft answer ${RUN}`;
const report = { steps: {}, mouse: [] };
let alice = null;
/** The draft's message id: its child row's id ends with it (`<list>-child-<thread>-<message>`). */
let draftId = null;
let conversationsBefore = true;
let folders = { drafts: "Drafts", trash: "Trash" };

function writeOriginal() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s27-draft-"));
  const file = path.join(dir, "original.eml");
  fs.writeFileSync(
    file,
    [
      `Date: ${new Date(Date.now() - 60000).toUTCString().replace("GMT", "+0000")}`,
      "From: Grace Hopper <grace@example.org>",
      "To: Alice Archer <alice@vicemail.test>",
      `Subject: ${MARK}`,
      `Message-ID: <s27-draft-${RUN}@e2e.vicemail.test>`,
      "MIME-Version: 1.0",
      "Content-Type: text/plain; charset=utf-8",
      "",
      "Can we meet on Monday?",
      "",
    ].join("\r\n"),
  );
  return file;
}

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

/** One real mouse event at a point of the viewport (CSS pixels), as columns.e2e.mjs sends them. */
async function mouse(kind, point) {
  const viewportHeight = await browser.execute(() => innerHeight);
  const result = await coreCall("e2e_native_mouse_event", { kind, x: point.x, y: point.y, viewportHeight });
  report.mouse = [...report.mouse.slice(-20), result];
  return result;
}

/** The conversation row of `MARK` in the open list: its toggle, whether it is unfolded. */
const conversationFacts = () =>
  browser.execute((mark) => {
    const row = [...document.querySelectorAll('[data-testid="message-list"] [data-testid="message-row"]')].find((r) =>
      r.querySelector('[data-testid="row-name"]')?.textContent?.includes(mark),
    );
    if (!row) return null;
    return {
      id: row.id,
      expanded: row.getAttribute("aria-expanded"),
      replies: row.querySelector('[data-testid="row-replies"]')?.textContent ?? null,
    };
  }, MARK);

/** The child rows of the open list: their names and the box of the draft's row and its trash. */
const childFacts = () =>
  browser.execute((message) => {
    const box = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { left: r.left, top: r.top, width: r.width, height: r.height };
    };
    const rows = [...document.querySelectorAll('[data-testid="message-list"] [data-testid="child-row"]')];
    const names = rows.map((r) => r.querySelector('[data-testid="row-name"]')?.textContent ?? "");
    const draft = rows.find((r) => r.id.endsWith(`-${message}`));
    const actions = draft?.querySelector('[data-testid="row-actions"]');
    const trash = draft?.querySelector('[data-testid="quick-delete"]');
    return {
      names,
      draft: draft
        ? {
            id: draft.id,
            name: draft.querySelector('[data-testid="row-name"]')?.textContent ?? "",
            row: box(draft),
            hovered: draft.matches(":hover"),
            actionsShown: actions ? getComputedStyle(actions).display !== "none" : false,
            trash: box(trash),
            trashDisabled: trash?.getAttribute("aria-disabled") ?? null,
          }
        : null,
    };
  }, String(draftId));

const noticeText = () => browser.execute(() => [...document.querySelectorAll('[data-testid="notice"]')].map((n) => n.textContent ?? ""));

/** Waits until the server has the draft `drafts` times in Drafts and `trash` times in the trash. */
async function serverHas({ drafts, trash }, what) {
  await browser.waitUntil(
    async () => (await folderCount(folders.drafts, MARK)).count === drafts && (await folderCount(folders.trash, MARK)).count === trash,
    { timeout: 60000, interval: 1000, timeoutMsg: `${what}: the server's ${folders.drafts} and ${folders.trash} did not get there` },
  );
}

/**
 * Unfolds the conversation in the open list, deletes the draft with a real click on the trash of
 * its hover bar, checks the notice, the row and the server, and undoes it.
 */
async function deleteAndUndo(step) {
  await browser.waitUntil(
    async () => {
      const facts = await conversationFacts();
      return facts !== null && facts.replies !== null;
    },
    { timeout: 60000, timeoutMsg: `${step}: no conversation row with replies for ${MARK}` },
  );
  const conversation = await conversationFacts();
  if (conversation.expanded !== "true") {
    await browser.execute((id) => document.getElementById(id)?.querySelector('[data-testid="row-replies"]')?.click(), conversation.id);
  }
  await browser.waitUntil(async () => (await childFacts()).draft !== null, { timeout: 20000, timeoutMsg: `${step}: no child row of the draft` });
  await browser.execute((id) => document.getElementById(id)?.scrollIntoView({ block: "center" }), (await childFacts()).draft.id);
  await browser.pause(200);
  let facts = await childFacts();
  report.steps[`${step}-before`] = facts;
  assert.match(facts.draft.name, /in Drafts/, `${step}: the draft's row names its folder`);

  // Hover (a real move) shows the quick actions; then a real click on the trash.
  await mouse("move", { x: facts.draft.row.left + facts.draft.row.width * 0.4, y: facts.draft.row.top + facts.draft.row.height / 2 });
  await browser.waitUntil(async () => (await childFacts()).draft?.actionsShown === true, { timeout: 5000, timeoutMsg: `${step}: hovering showed no quick actions` });
  facts = await childFacts();
  assert.equal(facts.draft.trashDisabled, null, `${step}: the trash is enabled`);
  const point = { x: facts.draft.trash.left + facts.draft.trash.width / 2, y: facts.draft.trash.top + facts.draft.trash.height / 2 };
  await mouse("move", point);
  await mouse("down", point);
  await mouse("up", point);

  await browser.waitUntil(async () => (await noticeText()).some((t) => t.includes("Moved to the trash")), {
    timeout: 10000,
    timeoutMsg: `${step}: no notice after the click on the trash`,
  });
  await serverHas({ drafts: 0, trash: 1 }, `${step}, deleted`);
  // For the report: the app's own copy of the draft (kept, as when deleting it in the Drafts folder).
  report.steps[`${step}-localDrafts`] = (await coreCall("list_drafts", { accountId: alice.id })).map((d) => ({ subject: d.subject, state: d.state }));
  // The child row stays in its conversation, in its new folder (decision 0049).
  await browser.waitUntil(async () => /in Trash/.test((await childFacts()).draft?.name ?? ""), {
    timeout: 20000,
    timeoutMsg: `${step}: the draft's row does not say it lies in the trash`,
  });
  report.steps[`${step}-deleted`] = await childFacts();

  await mouse("move", { x: 2, y: 2 });
  const undone = await browser.execute(() => {
    const notice = [...document.querySelectorAll('[data-testid="notice"]')].find((n) => n.textContent?.includes("Moved to the trash"));
    const undo = notice?.querySelector('[data-testid="notice-undo"]');
    undo?.click();
    return Boolean(undo);
  });
  assert.ok(undone, `${step}: the notice has no Undo`);
  await serverHas({ drafts: 1, trash: 0 }, `${step}, undone`);
  await browser.waitUntil(async () => /in Drafts/.test((await childFacts()).draft?.name ?? ""), {
    timeout: 20000,
    timeoutMsg: `${step}: the draft's row did not come back to Drafts`,
  });
  report.steps[`${step}-undone`] = await childFacts();
}

describe("stage 27: deleting a draft in an unfolded conversation", () => {
  before(async () => {
    await attach();
    await browser.setWindowSize(1440, 900);
    await coreCall("set_preferences", { preferences: { theme: "light", language: "en" } });
    conversationsBefore = (await coreCall("get_ui_preferences")).conversations;
    await setConversations(true);
    alice = await addAccount(ALICE, "Alice Archer");
    const bob = await addAccount(BOB, "Bob Baker");
    await browser.waitUntil(
      async () => {
        const accounts = await coreCall("list_accounts");
        return accounts.length === 2 && accounts.every((a) => a.status.state === "idle" && a.status.lastSyncAt !== null);
      },
      { timeout: 300000, interval: 500, timeoutMsg: "the first syncs did not finish" },
    );
    // alice may write, bob stays read-only (new accounts only read).
    await coreCall("set_writes_enabled", { accountId: alice.id, enabled: true });
    await coreCall("set_reading_preferences", { preferences: { markReadOnOpen: "never" } });
    const no = await $("button=No, thanks");
    if (await no.isExisting()) await no.click();

    const onServer = await serverFolders();
    const named = (flag, fallback) => Object.keys(onServer).find((name) => (onServer[name].flags ?? []).some((f) => f.toLowerCase() === flag)) ?? fallback;
    folders = { drafts: named("\\drafts", "Drafts"), trash: named("\\trash", "Trash") };
    report.steps.folders = folders;

    await appendMessages("INBOX", [writeOriginal()]);
    await coreCall("retry_account", { accountId: alice.id });
    const mailboxes = await coreCall("list_mailboxes", { accountId: alice.id });
    const inbox = mailboxes.find((m) => m.role === "inbox");
    let original = null;
    await browser.waitUntil(
      async () => {
        const page = await coreCall("list_messages", { mailboxId: inbox.id, cursor: null, limit: 50 });
        original = page.items.find((m) => m.subject === MARK) ?? null;
        return original !== null;
      },
      { timeout: 60000, interval: 500, timeoutMsg: "the message did not arrive" },
    );
    // alice answers; closing the composer sends the draft to her Drafts folder at once.
    const draft = await coreCall("create_draft", { request: { kind: "reply", messageId: original.id, language: "en" } });
    await coreCall("save_draft", {
      draftId: draft.id,
      update: {
        identityId: draft.identityId,
        to: draft.to,
        cc: draft.cc,
        bcc: draft.bcc,
        subject: draft.subject,
        format: "text",
        bodyHtml: "",
        bodyText: ANSWER,
        includeQuote: false,
        quotePosition: "below",
        includeSignature: false,
        signatureId: null,
      },
    });
    await coreCall("close_draft", { draftId: draft.id });
    await serverHas({ drafts: 1, trash: 0 }, "the draft saved");
    // The conversation has both messages once the app knows the draft in Drafts.
    await browser.waitUntil(
      async () => {
        await coreCall("retry_account", { accountId: alice.id });
        const view = await coreCall("get_thread", { messageId: original.id, mailboxId: inbox.id });
        return view.messages.length === 2;
      },
      { timeout: 60000, interval: 2000, timeoutMsg: "the draft did not join the conversation" },
    );
    const thread = await coreCall("get_thread", { messageId: original.id, mailboxId: inbox.id });
    const draftsFolder = mailboxes.find((m) => m.role === "drafts");
    draftId = thread.messages.find((entry) => entry.message.draft || entry.mailboxIds.includes(draftsFolder?.id))?.message.id ?? null;
    assert.ok(draftId !== null, "the conversation has no draft");
    report.steps.thread = thread.messages.map((entry) => ({
      mailboxIds: entry.mailboxIds,
      draft: entry.message.draft,
      subject: entry.message.subject,
    }));
    report.steps.bob = bob.id;
    await setSidebar(true);
  });

  after(async () => {
    await mouse("move", { x: 2, y: 2 }).catch(() => undefined);
    await setConversations(conversationsBefore).catch(() => undefined);
    const left = await coreCall("list_accounts").catch(() => []);
    for (const a of left) await coreCall("remove_account", { accountId: a.id }).catch((e) => console.log(`cleanup failed: ${e}`));
    fs.mkdirSync(SCREENSHOT_DIR, { recursive: true });
    fs.writeFileSync(path.join(SCREENSHOT_DIR, "s27-draft-report.json"), JSON.stringify(report, null, 2));
    console.log(`\nE2E REPORT ${JSON.stringify({ ...report, mouse: report.mouse.slice(-5) }, null, 2)}\n`);
  });

  it("in alice's inbox the trash of the draft's row deletes it, on the server too, and Undo brings it back", async () => {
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
    await deleteAndUndo("inbox");
  });

  it("in All inboxes the trash of the draft's row deletes it, on the server too, and Undo brings it back", async () => {
    const unified = await browser.$('[data-testid="unified-all"]');
    await unified.waitForExist({ timeout: 20000 });
    await unified.click();
    await browser.waitUntil(async () => (await unified.getAttribute("aria-current")) === "page", { timeoutMsg: "the unified inbox did not open" });
    await deleteAndUndo("unified");
  });

  it("caused no CSP violation", async () => {
    assert.deepEqual(await cspViolations(), []);
  });
});
