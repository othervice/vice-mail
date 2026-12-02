// Stage 27, item 3: a draft in an unfolded conversation. The user's own draft lies in Drafts and
// shows as a child row of its conversation in the inbox (stage 17, decision 0049). Deleting it
// acts like deleting it in the Drafts folder: the draft alone, through the outbox, with undo, from
// every route (the hover bar, the context menu, the Delete key, a swipe, a selection, the reading
// pane), in the account's inbox and in "All inboxes" (decision 0065: a row acts with the
// controller of its own folder, which a child row outside the listed folders also gets). A
// read-only account says why instead of doing nothing.
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { markOf } from "../src/features/messages/swipe/gesture";
import type { MailAction, ThreadView } from "../src/services/ipc";
import { useUiStore } from "../src/stores/ui";
import { makeAccount, makeMessage, makeView, mockCore, standardMailboxes } from "./support/core";
import { optionName } from "./support/names";
import { renderApp } from "./support/render";
import { CONVERSATION_PREFERENCES } from "./support/uiPrefs";

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
});

const ADA = makeAccount({ writesEnabled: true });
const now = Date.now();
const ANNA = { name: "Anna", email: "anna@example.org" };
const ME = { name: "Ada Lovelace", email: "ada@vicemail.test" };
// Anna asks, Anna adds something, Ada's answer waits in Drafts.
const FIRST = makeMessage({ id: 1000, mailboxId: 1, subject: "Plan", from: ANNA, date: now - 3 * 3_600_000, preview: "Montag?" });
const ANSWER = makeMessage({ id: 1200, mailboxId: 1, subject: "Re: Plan", from: ANNA, date: now - 3_600_000, preview: "Oder Dienstag" });
const DRAFT = makeMessage({ id: 1300, mailboxId: 3, subject: "Re: Plan", from: ME, to: [ANNA], date: now - 1_800_000, draft: true, preview: "Dienstag passt" });
// A single message, newer than the conversation: it stands first.
const SOLO = makeMessage({ id: 1400, mailboxId: 1, subject: "Allein", from: { name: "Uma", email: "uma@example.org" }, date: now - 600_000 });
const thread: ThreadView = {
  threadId: 7,
  messages: [FIRST, ANSWER, DRAFT].map((message) => ({ message, mailboxIds: [message.mailboxId] })),
  total: 3,
};

type View = "inbox" | "unified";

function setup({ view, writes = true, swipeLeft }: { view: View; writes?: boolean; swipeLeft?: "delete" }) {
  const account = writes ? ADA : makeAccount({ writesEnabled: false });
  const core = mockCore({
    accounts: [account],
    mailboxes: standardMailboxes(),
    messages: { 1: [SOLO, ANSWER, FIRST], 3: [DRAFT] },
    views: Object.fromEntries([FIRST, ANSWER, DRAFT, SOLO].map((m) => [m.id, makeView(m)])),
    readingPreferences: { markReadOnOpen: "never" },
    conversations: { threadOf: { [FIRST.id]: 7, [ANSWER.id]: 7, [DRAFT.id]: 7 } },
    search: { threadViews: { [ANSWER.id]: thread } },
    ui: {
      preferences: {
        ...CONVERSATION_PREFERENCES,
        ...(swipeLeft && { swipeActions: { left: swipeLeft, right: "toggleRead" } }),
      },
    },
  });
  const rendered = renderApp();
  if (view === "unified") {
    act(() => {
      useUiStore.getState().showUnifiedInbox({ kind: "all" });
    });
  }
  return { core, ...rendered };
}

/** The list with the conversation unfolded: its rows and the draft's child row. */
async function unfolded(view: View, user: ReturnType<typeof renderApp>["user"]) {
  const list = await screen.findByRole("tree", { name: view === "unified" ? "Messages in All inboxes" : "Messages in Inbox" });
  await waitFor(() => {
    expect(within(list).getAllByRole("treeitem")).toHaveLength(2);
  });
  const rows = within(list).getAllByRole("treeitem");
  const conversation = rows.find((row) => row.hasAttribute("aria-expanded")) as HTMLElement;
  const solo = rows.find((row) => !row.hasAttribute("aria-expanded")) as HTMLElement;
  await user.click(within(conversation).getByTestId("row-replies"));
  await waitFor(() => {
    expect(within(list).queryAllByTestId("child-row")).toHaveLength(3);
  });
  const draftRow = () => within(list).getAllByTestId("child-row").find((row) => optionName(row).includes("Dienstag passt")) as HTMLElement;
  // Its folder shows beside it.
  expect(draftRow().textContent).toContain("Drafts");
  return { list, solo, draftRow };
}

const actionCalls = (core: ReturnType<typeof mockCore>) =>
  core.callsOf("apply_action") as { action: MailAction; messages: { mailboxId: number; messageId: number }[] }[];

const DRAFT_REF = { mailboxId: 3, messageId: DRAFT.id };

/** The notice of the delete, with its undo, which undoes it. */
async function undoTheDelete(core: ReturnType<typeof mockCore>, user: ReturnType<typeof renderApp>["user"]) {
  const notice = (await screen.findAllByTestId("notice")).find((n) => n.textContent.includes("Moved to the trash"));
  expect(notice).toBeTruthy();
  await user.click(within(notice as HTMLElement).getByRole("button", { name: /Undo/ }));
  await waitFor(() => {
    expect(core.callsOf("undo_action")).toHaveLength(1);
  });
}

describe.each<View>(["inbox", "unified"])("deleting the user's draft in an unfolded conversation (%s)", (view) => {
  it("the trash of its hover bar deletes the draft alone, through the outbox, with undo", async () => {
    const { core, user } = setup({ view });
    const { draftRow } = await unfolded(view, user);
    const trash = within(draftRow()).getByTestId("quick-delete");
    expect(trash.getAttribute("aria-disabled")).toBeNull();
    await user.click(trash);
    await waitFor(() => {
      expect(actionCalls(core)).toHaveLength(1);
    });
    expect(actionCalls(core)[0]).toMatchObject({ action: { type: "delete" }, messages: [DRAFT_REF] });
    // The draft acts alone: the core is not asked for its conversation.
    expect(core.callsOf("conversation_targets")).toEqual([]);
    await undoTheDelete(core, user);
  });

  it("the context menu's Delete deletes it", async () => {
    const { core, user } = setup({ view });
    const { draftRow } = await unfolded(view, user);
    await act(async () => {
      fireEvent.contextMenu(draftRow(), { clientX: 200, clientY: 150 });
      await Promise.resolve();
    });
    const menu = await screen.findByRole("menu", { name: /^Actions for/ });
    await user.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    await waitFor(() => {
      expect(actionCalls(core)).toHaveLength(1);
    });
    expect(actionCalls(core)[0]).toMatchObject({ action: { type: "delete" }, messages: [DRAFT_REF] });
    await undoTheDelete(core, user);
  });

  it("the Delete key deletes the selected draft", async () => {
    const { core, user } = setup({ view });
    const { list, draftRow } = await unfolded(view, user);
    await user.click(draftRow());
    list.focus();
    await user.keyboard("{Delete}");
    await waitFor(() => {
      expect(actionCalls(core)).toHaveLength(1);
    });
    expect(actionCalls(core)[0]).toMatchObject({ action: { type: "delete" }, messages: [DRAFT_REF] });
  });

  it("the Delete button of the reading pane deletes the opened draft", async () => {
    const { core, user } = setup({ view });
    const { draftRow } = await unfolded(view, user);
    await user.click(draftRow());
    const toolbar = await screen.findByRole("toolbar", { name: "Message actions" });
    await user.click(within(toolbar).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(actionCalls(core)).toHaveLength(1);
    });
    expect(actionCalls(core)[0]).toMatchObject({ action: { type: "delete" }, messages: [DRAFT_REF] });
  });

  it("swiping the draft row with the delete action deletes it", async () => {
    const { core, user } = setup({ view, swipeLeft: "delete" });
    const { draftRow } = await unfolded(view, user);
    const row = draftRow();
    const target = row.querySelector("[data-testid='child-text']") ?? row;
    const distance = markOf(800) + 30;
    for (let i = 0; i < 6; i += 1) fireEvent.wheel(target, { deltaX: distance / 6, deltaY: 0 });
    await waitFor(() => {
      expect(actionCalls(core)).toHaveLength(1);
    });
    expect(actionCalls(core)[0]).toMatchObject({ action: { type: "delete" }, messages: [DRAFT_REF] });
  });

  it("a selection of the draft and another row deletes each as it was chosen", async () => {
    const { core, user } = setup({ view });
    const { solo, draftRow } = await unfolded(view, user);
    await user.click(solo);
    await user.keyboard("{Meta>}");
    await user.click(draftRow());
    await user.keyboard("{/Meta}");
    expect(draftRow().getAttribute("aria-selected")).toBe("true");
    await act(async () => {
      fireEvent.contextMenu(draftRow(), { clientX: 200, clientY: 150 });
      await Promise.resolve();
    });
    const menu = await screen.findByRole("menu", { name: /^Actions for/ });
    await user.click(within(menu).getByRole("menuitem", { name: "Delete" }));
    await waitFor(() => {
      expect(actionCalls(core).flatMap((call) => call.messages)).toHaveLength(2);
    });
    expect(actionCalls(core).every((call) => call.action.type === "delete")).toBe(true);
    expect(actionCalls(core).flatMap((call) => call.messages)).toEqual(expect.arrayContaining([DRAFT_REF, { mailboxId: 1, messageId: SOLO.id }]));
  });

  it("a read-only account says why instead of doing nothing", async () => {
    const { core, user } = setup({ view, writes: false });
    const { draftRow } = await unfolded(view, user);
    const trash = within(draftRow()).getByTestId("quick-delete");
    expect(trash.getAttribute("aria-disabled")).toBe("true");
    await user.click(trash);
    const notice = await screen.findByTestId("notice");
    expect(notice.dataset["noticeKind"]).toBe("readOnly");
    expect(actionCalls(core)).toEqual([]);
  });
});
