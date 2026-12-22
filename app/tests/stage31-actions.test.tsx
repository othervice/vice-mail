import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createQueryClient } from "../src/app/queryClient";
import { comfortNoticeText } from "../src/features/comfort/notices";
import { createI18n } from "../src/i18n";
import type { ThreadView, UiPreferences } from "../src/services/ipc";
import { useNoticeStore, type ComfortNotice } from "../src/stores/notices";
import { ipcError, makeAccount, makeMailbox, makeMessage, makeView, mockCore, standardMailboxes } from "./support/core";
import { toolbarAction } from "./support/reading";
import { renderApp } from "./support/render";
import { CONVERSATION_PREFERENCES, DEFAULT_WINDOW_LAYOUT } from "./support/uiPrefs";

// Stage 31 (review, findings 8 to 10): moving and tagging the message a conversation shows, the
// question for a missing folder in mixed lists, and an "Undo" that did not work.

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  useNoticeStore.setState({ notices: [], lastUndo: null });
});

const ADA = makeAccount({ writesEnabled: true });
const now = Date.now();

describe("pickers for a message that is not a row of the list", () => {
  // The row is the newest message; the pane shows the oldest unread one.
  const FIRST = makeMessage({ id: 1000, mailboxId: 1, subject: "Plan", date: now - 2 * 3_600_000, unread: true });
  const ANSWER = makeMessage({ id: 1200, mailboxId: 1, subject: "Re: Plan", date: now - 3_600_000 });
  const THREAD: ThreadView = { threadId: 7, messages: [FIRST, ANSWER].map((message) => ({ message, mailboxIds: [1] })), total: 2 };

  async function openConversation() {
    const core = mockCore({
      accounts: [ADA],
      mailboxes: standardMailboxes(),
      messages: { 1: [ANSWER, FIRST] },
      views: Object.fromEntries([FIRST, ANSWER].map((m) => [m.id, makeView(m)])),
      readingPreferences: { markReadOnOpen: "never" },
      conversations: { threadOf: { [FIRST.id]: 7, [ANSWER.id]: 7 } },
      search: { threadViews: { [ANSWER.id]: THREAD, [FIRST.id]: THREAD } },
      ui: { preferences: CONVERSATION_PREFERENCES },
    });
    const app = renderApp();
    const list = await screen.findByRole("tree", { name: "Messages in Inbox" });
    await app.user.click((await within(list).findAllByRole("treeitem"))[0]!);
    await waitFor(() => {
      expect(core.callsOf("get_message").at(-1)).toMatchObject({ messageId: FIRST.id });
    });
    return { core, ...app };
  }
  const press = async (user: Awaited<ReturnType<typeof openConversation>>["user"], name: string) => {
    await user.click(await toolbarAction(user, await screen.findByRole("toolbar", { name: "Message actions" }), name));
  };

  it("“Move to folder” moves the message the pane shows", async () => {
    const { core, user } = await openConversation();
    await press(user, "Move to folder");
    const picker = await screen.findByTestId("move-picker");
    await user.click(within(picker).getByText("Projekte"));
    await waitFor(() => {
      expect(core.callsOf("apply_action")).toMatchObject([
        { action: { type: "move", target: 5 }, messages: [{ mailboxId: 1, messageId: FIRST.id }] },
      ]);
    });
  });

  it("tags go onto it, show at once and come off again", async () => {
    const { core, user } = await openConversation();
    await press(user, "Tags");
    const editor = await screen.findByTestId("tag-editor");
    await user.type(within(editor).getByRole("combobox"), "wichtig{Enter}");
    await user.click(await within(editor).findByTestId("remove-tag-wichtig"));
    await waitFor(() => {
      expect(core.callsOf("apply_action")).toMatchObject([
        { action: { type: "addKeyword", keyword: "wichtig" }, messages: [{ messageId: FIRST.id }] },
        { action: { type: "removeKeyword", keyword: "wichtig" }, messages: [{ messageId: FIRST.id }] },
      ]);
    });
    await waitFor(() => {
      expect(within(editor).queryByTestId("remove-tag-wichtig")).toBeNull();
    });
  });
});

describe("a missing folder in a mixed list", () => {
  const WORK = makeAccount({ id: "33333333-3333-4333-8333-333333333333", email: "work@example.com", displayName: "Work", writesEnabled: true });
  const MAILS = [
    makeMessage({ id: 3000, accountId: ADA.id, mailboxId: 1, subject: "Privat", date: now - 60_000 }),
    makeMessage({ id: 2000, accountId: WORK.id, mailboxId: 20, subject: "Projekt", date: now - 120_000 }),
    makeMessage({ id: 1000, accountId: ADA.id, mailboxId: 1, subject: "Alt", date: now - 180_000 }),
  ];

  async function openWorkMail(preferences?: UiPreferences, position?: "replace") {
    const core = mockCore({
      accounts: [ADA, WORK],
      mailboxes: [
        ...standardMailboxes(),
        makeMailbox({ id: 20, accountId: WORK.id, path: "INBOX", role: "inbox", roleSource: "server" }),
        makeMailbox({ id: 21, accountId: WORK.id, path: "Ablage" }),
      ],
      messages: { 1: [MAILS[0]!, MAILS[2]!], 20: [MAILS[1]!] },
      views: Object.fromEntries(MAILS.map((m) => [m.id, makeView(m)])),
      readingPreferences: { markReadOnOpen: "never" },
      ui: { ...(preferences && { preferences }), ...(position && { layout: { ...DEFAULT_WINDOW_LAYOUT, readingPane: position } }) },
    });
    const app = renderApp();
    await app.user.click(await screen.findByRole("button", { name: /^Show the inbox of/ }));
    const choices = await screen.findByRole("list", { name: "Show the inbox of" });
    await app.user.click(within(choices).getByRole("button", { name: "All accounts" }));
    const list = await screen.findByRole("listbox", { name: "Messages in All inboxes" });
    const row = await within(list).findByRole("option", { name: /Projekt/ });
    if (position) await app.user.dblClick(row);
    else await app.user.click(row);
    await waitFor(() => {
      expect(core.callsOf("get_message").at(-1)).toMatchObject({ messageId: 2000 });
    });
    return { core, ...app };
  }

  it("the question stays although the cursor moved on, and the answer archives the mail", async () => {
    const { core, user } = await openWorkMail();
    await user.keyboard("e");
    const prompt = await screen.findByTestId("missing-mailbox");
    // The question's keys win: a second E does not archive the next mail.
    act(() => {
      fireEvent.keyDown(document.body, { key: "e" });
    });
    expect(core.callsOf("apply_action")).toHaveLength(1);
    await user.click(within(prompt).getByRole("combobox", { name: "Use an existing folder" }));
    await user.keyboard("{Enter}");
    await waitFor(() => {
      expect(core.callsOf("set_mailbox_role")).toEqual([{ mailboxId: 21, role: "archive" }]);
      expect(core.callsOf("apply_action").at(-1)).toMatchObject({ action: { type: "archive" }, messages: [{ mailboxId: 20, messageId: 2000 }] });
    });
    expect(core.callsOf("apply_action")).toHaveLength(2);
  });

  it("with the message in place of the list the question lies over the message, not in the hidden list", async () => {
    const { user } = await openWorkMail(undefined, "replace");
    await user.keyboard("e");
    const prompt = await screen.findByTestId("missing-mailbox");
    expect(prompt.closest("[inert]")).toBeNull();
  });
});

describe("an Undo that did not work", () => {
  const BATCH = { addresses: [], messages: [] } as unknown as Extract<ComfortNotice, { type: "contactSpam" }>["undo"];
  it.each<[string, ComfortNotice]>([
    ["unsnooze_messages", { type: "snoozed", count: 1, until: now + 1000, messageIds: [1] }],
    ["clear_follow_up", { type: "followUpSet", count: 1, due: now + 1000, answered: 0, messageIds: [1] }],
    ["unblock_sender", { type: "sendersBlocked", addresses: ["a@example.org", "b@example.org"] }],
    ["undo_contact_spam", { type: "contactSpam", email: "a@example.org", name: "A", undo: BATCH, moved: 1, kept: 0 }],
    ["mark_spam_locally", { type: "spamCleared", messageIds: [1] }],
  ])("%s: says so", async (command, notice) => {
    const core = mockCore({ accounts: [ADA], fail: (cmd) => (cmd === command ? ipcError("internal") : undefined) });
    comfortNoticeText(createI18n("en").t, "en", notice).undo?.(createQueryClient());
    await waitFor(() => {
      expect(useNoticeStore.getState().notices.map((n) => n.content)).toMatchObject([{ kind: "error", context: "undo", error: { code: "internal" } }]);
    });
    expect(core.callsOf(command).length).toBe(notice.type === "sendersBlocked" ? 2 : 1);
  });
});
