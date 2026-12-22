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
