import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { emit } from "@tauri-apps/api/event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MessageListItem } from "../src/services/ipc";
import { openComposer, useComposerStore } from "../src/stores/composer";
import { makeDraft } from "./support/compose";
import { holdFirstAnswer, ipcError, makeAccount, makeMessages, makeView, mockCore, standardMailboxes } from "./support/core";
import { renderApp } from "./support/render";

// Stage 31 (review, finding 11): the shell asks the page to save before a window closes, the app
// quits or restarts for an update; the page answers once what was typed is saved.

const ADA = makeAccount({ writesEnabled: true });

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  useComposerStore.setState({ session: null, openDraftId: null, sends: [], problems: [] });
});

async function setup(options: Parameters<typeof mockCore>[0] = {}) {
  const items = makeMessages(2);
  const first = items[0] as MessageListItem;
  const draft = makeDraft({ accountId: ADA.id, subject: "Plan" });
  const core = mockCore({
    accounts: [ADA],
    mailboxes: standardMailboxes(),
    messages: { 1: items },
    views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
    readingPreferences: { markReadOnOpen: "never" },
    compose: { drafts: [draft], replies: { [first.id]: { accountId: ADA.id, subject: "Re" } } },
    ...options,
  });
  const app = renderApp();
  await waitFor(() => {
    expect(core.desktop.savesReady).toBe(1);
  });
  const openDraft = async () => {
    act(() => {
      openComposer({ kind: "draft", draftId: draft.id, draft });
    });
    await screen.findByLabelText("Subject");
  };
  return { core, draft, openDraft, ...app };
}

/** The shell asks: the window is about to close, or the app to quit. */
const ask = (request: number) => act(() => emit("save-drafts-asked", { request }));

describe("saving what was typed before the page goes", () => {
  it("answers at once when nothing is open", async () => {
    const { core } = await setup();
    await ask(1);
    await waitFor(() => {
      expect(core.desktop.draftsSaved).toEqual([{ request: 1, failed: false }]);
    });
    expect(core.callsOf("save_draft")).toEqual([]);
  });

  it("the composer saves its text and a recipient still being typed, then the page answers", async () => {
    const save = holdFirstAnswer("save_draft");
    const { core, draft, openDraft } = await setup({ hold: save.hold });
    await openDraft();
    fireEvent.change(screen.getByTestId("composer-text-body"), { target: { value: "Bis morgen" } });
    const to = screen.getByRole("combobox", { name: "To" });
    act(() => {
      to.focus();
    });
    fireEvent.change(to, { target: { value: "grace@example.org" } });
    await ask(7);
    await waitFor(() => {
      expect(core.callsOf("save_draft").length).toBeGreaterThan(0);
    });
    expect(core.desktop.draftsSaved, "not before the core has it").toEqual([]);
    save.release();
    await waitFor(() => {
      expect(core.desktop.draftsSaved).toEqual([{ request: 7, failed: false }]);
    });
    expect(core.compose.drafts.get(draft.id)).toMatchObject({ bodyText: "Bis morgen", to: [{ name: null, email: "grace@example.org" }] });
  });

  it("a quick reply whose draft is not there yet is created and saved", async () => {
    const create = holdFirstAnswer("create_draft");
    const { core, user } = await setup({ hold: create.hold });
    const list = await screen.findByRole("listbox", { name: /^Messages in/ });
    await user.click((await within(list).findAllByRole("option"))[0]!);
    const field = await screen.findByRole("textbox", { name: /^Quick reply to/ });
    fireEvent.change(field, { target: { value: "Passt!" } });
    await ask(2);
    expect(core.desktop.draftsSaved).toEqual([]);
    create.release();
    await waitFor(() => {
      expect(core.desktop.draftsSaved).toEqual([{ request: 2, failed: false }]);
    });
    expect([...core.compose.drafts.values()].map((d) => d.bodyText)).toContain("Passt!");
  });

  it("a composer that another one just replaced is still waited for", async () => {
    const save = holdFirstAnswer("save_draft");
    const { core, draft, openDraft } = await setup({ hold: save.hold });
    await openDraft();
    fireEvent.change(screen.getByTestId("composer-text-body"), { target: { value: "Erster" } });
    act(() => {
      openComposer({ kind: "new", accountId: ADA.id });
    });
    await ask(3);
    expect(core.desktop.draftsSaved).toEqual([]);
    save.release();
    await waitFor(() => {
      expect(core.desktop.draftsSaved).toEqual([{ request: 3, failed: false }]);
    });
    expect(core.compose.drafts.get(draft.id)?.bodyText).toBe("Erster");
  });

  it("says when a draft could not be saved, and does not bring a discarded one back", async () => {
    let broken = true;
    const { core, user, openDraft } = await setup({ fail: (cmd) => (cmd === "save_draft" && broken ? ipcError("internal") : undefined) });
    await openDraft();
    fireEvent.change(screen.getByTestId("composer-text-body"), { target: { value: "x" } });
    await ask(4);
    await waitFor(() => {
      expect(core.desktop.draftsSaved).toEqual([{ request: 4, failed: true }]);
    });
    broken = false;
    const before = core.callsOf("save_draft").length;
    await user.click(screen.getByTestId("composer-discard"));
    await user.click(await screen.findByTestId("confirm-dialog-confirm"));
    await waitFor(() => {
      expect(screen.queryByTestId("composer")).toBeNull();
    });
    await ask(5);
    await waitFor(() => {
      expect(core.desktop.draftsSaved.at(-1)).toEqual({ request: 5, failed: false });
    });
    expect(core.callsOf("save_draft")).toHaveLength(before);
  });
});
