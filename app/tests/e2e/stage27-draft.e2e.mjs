// Stage 27, item 3 (decisions 0065, 0095), in the real app against the local test server: a draft
// in an unfolded conversation can be deleted from the trash of its hover bar, like in the Drafts
// folder, and then it is gone.
// 1. alice (writes allowed) gets a message and a reply in her INBOX and answers as a draft: the
//    app's own draft goes to her Drafts folder on the server and is the conversation's third
//    message ("2 replies").
// 2. In alice's inbox the conversation unfolds; the draft's child row says "in Drafts". Hovering it
//    (a real mouse move) shows its quick actions; a click on the trash (real mouse down and up)
//    moves the draft to the trash, on the server too, with the notice "Moved to the trash"; the
//    child row leaves the conversation and the pill says "1 reply" (decision 0095). "Undo" brings
//    it back to Drafts, on the server too, with "2 replies".
// 3. The same in "All inboxes" (alice and bob, bob read-only): before stage 27 the click did
//    nothing there (decision 0065: only the listed folders had an action controller).
// 4. The draft open in the composer is deleted (from the Drafts folder's list, through the core):
//    the composer says so calmly and stays open; closed without a change, the draft stays deleted.
// 5. No CSP violation.
// The restart spec (stage27-draft-restart.e2e.mjs) checks that the next start offers only the
// draft still being written, never the deleted one, and removes the accounts.
//
// Sets up its own accounts (alice writable, bob read-only), appends two `S27 draft <run>` messages
// to alice's INBOX, answers as a draft and writes a second draft to bob. The facts go to
// tests/e2e/screenshots/s27-draft-report.json.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { $, browser } from "@wdio/globals";
import { attach, coreCall, cspViolations, SCREENSHOT_DIR, setConversations, setSidebar, testId, writeState } from "./support/app.mjs";
import { ALICE, SERVER, appendMessages, folderCount, serverFolders } from "./support/testmail.mjs";

const BOB = { email: "bob@vicemail.test", password: "bob-test-pw" };
const RUN = Date.now().toString(36);
const MARK = `S27 draft ${RUN}`;
const ANSWER = `Draft answer ${RUN}`;
/** A draft still being written: the next start offers it (the restart spec). */
const LIVE = `S27 still writing ${RUN}`;
const report = { steps: {}, mouse: [] };
let alice = null;
/** The draft's message id: its child row's id ends with it (`<list>-child-<thread>-<message>`). */
let draftId = null;
let conversationsBefore = true;
let folders = { drafts: "Drafts", trash: "Trash" };

function writeConversation() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "s27-draft-"));
  const message = (name, minutesAgo, headers, text) => {
    const file = path.join(dir, name);
    fs.writeFileSync(
      file,
      [
        `Date: ${new Date(Date.now() - minutesAgo * 60000).toUTCString().replace("GMT", "+0000")}`,
        "From: Grace Hopper <grace@example.org>",
        "To: Alice Archer <alice@vicemail.test>",
        ...headers,
        "MIME-Version: 1.0",
        "Content-Type: text/plain; charset=utf-8",
        "",
        text,
        "",
      ].join("\r\n"),
    );
    return file;
  };
  const first = `<s27-draft-${RUN}@e2e.vicemail.test>`;
  return [
    message("original.eml", 3, [`Subject: ${MARK}`, `Message-ID: ${first}`], "Can we meet on Monday?"),
    message("reply.eml", 2, [`Subject: Re: ${MARK}`, `Message-ID: <s27-draft-${RUN}-2@e2e.vicemail.test>`, `In-Reply-To: ${first}`, `References: ${first}`], "Or Tuesday?"),
  ];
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

/** How many replies the pill of the conversation row says, null without a pill. */
const repliesOf = (facts) => (facts?.replies ? Number(/(\d+)/.exec(facts.replies)?.[1] ?? Number.NaN) : null);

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
  assert.equal(repliesOf(await conversationFacts()), 2, `${step}: the conversation counts the draft`);
  assert.equal(facts.names.length, 3);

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
  // Decision 0095: the deleted draft leaves the conversation; the pill counts one reply less.
  await browser.waitUntil(async () => (await childFacts()).draft === null && repliesOf(await conversationFacts()) === 1, {
    timeout: 20000,
    timeoutMsg: `${step}: the draft stayed in the conversation: ${JSON.stringify({ children: await childFacts(), row: await conversationFacts() })}`,
  });
  const deleted = await childFacts();
  assert.equal(deleted.names.length, 2, `${step}: the other two messages stay: ${JSON.stringify(deleted.names)}`);
  assert.ok(!deleted.names.some((name) => /in Trash/.test(name)), `${step}: no child from the trash`);
  // Its local copy is no longer offered as a draft.
  const local = await coreCall("list_drafts", { accountId: alice.id });
  assert.ok(!local.some((d) => d.subject === `Re: ${MARK}`), `${step}: the deleted draft is still listed`);
  report.steps[`${step}-deleted`] = { children: deleted.names, row: await conversationFacts(), localDrafts: local.map((d) => d.subject) };

  await mouse("move", { x: 2, y: 2 });
  const undone = await browser.execute(() => {
    const notice = [...document.querySelectorAll('[data-testid="notice"]')].find((n) => n.textContent?.includes("Moved to the trash"));
    const undo = notice?.querySelector('[data-testid="notice-undo"]');
    undo?.click();
    return Boolean(undo);
  });
  assert.ok(undone, `${step}: the notice has no Undo`);
  await serverHas({ drafts: 1, trash: 0 }, `${step}, undone`);
  await browser.waitUntil(async () => repliesOf(await conversationFacts()) === 2 && /in Drafts/.test((await childFacts()).draft?.name ?? ""), {
    timeout: 20000,
    timeoutMsg: `${step}: the draft did not come back: ${JSON.stringify({ children: await childFacts(), row: await conversationFacts() })}`,
  });
  assert.ok((await coreCall("list_drafts", { accountId: alice.id })).some((d) => d.subject === `Re: ${MARK}`), `${step}: undo brings the draft back`);
  report.steps[`${step}-undone`] = { children: (await childFacts()).names, row: await conversationFacts() };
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

    await appendMessages("INBOX", writeConversation());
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
        return view.messages.length === 3;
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
    // The accounts and drafts stay for the restart spec, which removes them.
    writeState({ s27: { conversationsBefore, deleted: `Re: ${MARK}`, live: LIVE } });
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

  it("says so calmly in the composer when its open draft is deleted; closed unchanged, it stays deleted", async () => {
    // A second draft, to bob, saved and closed: the next start offers it.
    const live = await coreCall("create_draft", { request: { kind: "new", accountId: alice.id, identityId: null, to: [{ name: "Bob Baker", email: BOB.email }] } });
    await coreCall("save_draft", {
      draftId: live.id,
      update: {
        identityId: live.identityId,
        to: [{ name: "Bob Baker", email: BOB.email }],
        cc: [],
        bcc: [],
        subject: LIVE,
        format: "text",
        bodyHtml: "",
        bodyText: "Still writing.",
        includeQuote: false,
        quotePosition: "below",
        includeSignature: false,
        signatureId: null,
      },
    });
    await coreCall("close_draft", { draftId: live.id });

    // The answer opens in the composer from its row ("Edit draft" in the reading pane).
    await browser.execute((id) => document.getElementById(id)?.click(), (await childFacts()).draft.id);
    const edit = testId("action-editDraft");
    await edit.waitForExist({ timeout: 20000 });
    await edit.click();
    await testId("composer").waitForExist({ timeout: 20000 });
    await browser.waitUntil(async () => (await browser.execute(() => document.querySelector('[data-testid="composer"] input[aria-label="Subject"]')?.value ?? "")) === `Re: ${MARK}`, {
      timeout: 20000,
      timeoutMsg: "the composer did not open the draft",
    });
    assert.equal(await testId("composer-deleted").isExisting(), false);

    // Deleted from the Drafts folder's list meanwhile (the core sees the same action from any list).
    const mailboxes = await coreCall("list_mailboxes", { accountId: alice.id });
    const draftsBox = mailboxes.find((m) => m.role === "drafts");
    const copy = (await coreCall("list_messages", { mailboxId: draftsBox.id, cursor: null, limit: 50 })).items.find((m) => m.subject === `Re: ${MARK}`);
    assert.ok(copy, "the draft's copy in Drafts");
    await coreCall("apply_action", { action: { type: "delete" }, messages: [{ mailboxId: draftsBox.id, messageId: copy.id }], requestId: crypto.randomUUID() });
    const notice = testId("composer-deleted");
    await notice.waitForExist({ timeout: 20000 });
    report.steps.composerNotice = await notice.getText();
    assert.match(report.steps.composerNotice, /This draft was deleted/);
    assert.match(report.steps.composerNotice, /If you keep writing, it is saved as a new draft\./);
    assert.equal(await browser.execute(() => document.querySelector('[data-testid="composer"] input[aria-label="Subject"]')?.disabled), false, "still editable");
    await testId("composer-close").click();
    await testId("composer").waitForExist({ reverse: true, timeout: 20000 });
    await serverHas({ drafts: 0, trash: 1 }, "deleted while open");
    const local = await coreCall("list_drafts", { accountId: alice.id });
    report.steps.localDraftsAtTheEnd = local.map((d) => d.subject);
    assert.deepEqual(report.steps.localDraftsAtTheEnd, [LIVE]);
    // Nothing of the delete is pending any more, so the next start drops the deleted draft.
    await browser.waitUntil(async () => (await coreCall("get_outbox_counts", { accountId: alice.id })).pending === 0, {
      timeout: 60000,
      timeoutMsg: "the outbox did not settle",
    });
  });

  it("caused no CSP violation", async () => {
    assert.deepEqual(await cspViolations(), []);
  });
});
