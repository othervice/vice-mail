import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { DraftUpdate } from "../src/services/ipc";
import { openComposer, useComposerStore } from "../src/stores/composer";
import { useNoticeStore } from "../src/stores/notices";
import { useRedirectStore } from "../src/stores/redirect";
import { makeDraft, makeIdentity, type ComposeFakeOptions } from "./support/compose";
import { menuEntry, openComposerMenu } from "./support/composerMenus";
import { holdFirstAnswer, ipcError, makeAccount, makeMessages, makeView, mockCore, standardMailboxes, type Failure } from "./support/core";
import { dropFiles, fileTransfer } from "./support/fileDrop";
import { renderApp } from "./support/render";

// Stage 31 (review, findings 2 to 7): a mail goes out whole or not at all, a composer never closes
// another one or loses text it could not save, and a question's keys never reach the mail behind it.

const ADA = makeAccount({ id: "11111111-1111-4111-8111-111111111111", email: "ada@vicemail.test", writesEnabled: true });
const WORK = makeAccount({ id: "22222222-2222-4222-8222-222222222222", email: "ada@work.test", writesEnabled: true });
const GRACE = { name: "Grace Hopper", email: "grace@example.org" };
const TEAM = {
  id: "0b5e8f43-6c1f-4a51-9a51-000000000001",
  name: "Team",
  members: [
    { email: "lin@example.net", name: "Lin", contact: null },
    { email: "zoe@example.net", name: "Zoe", contact: null },
  ],
};
const IDENTITIES = {
  [ADA.id]: [makeIdentity({ id: 1, accountId: ADA.id, email: ADA.email, name: "Ada" })],
  [WORK.id]: [makeIdentity({ id: 11, accountId: WORK.id, email: WORK.email, name: "Ada at work" })],
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  useComposerStore.setState({ session: null, openDraftId: null, sends: [], problems: [] });
  useNoticeStore.setState({ notices: [], lastUndo: null });
  useRedirectStore.setState({ target: null });
});

interface Options {
  compose?: ComposeFakeOptions;
  hold?: NonNullable<Parameters<typeof mockCore>[0]>["hold"];
  fail?: (cmd: string, args: Record<string, unknown>) => Failure | undefined;
}

async function setup({ compose = {}, hold, fail }: Options = {}) {
  const items = makeMessages(3);
  const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Plan", bodyText: "Hallo" });
  const core = mockCore({
    accounts: [ADA, WORK],
    mailboxes: standardMailboxes(),
    messages: { 1: items },
    views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
    readingPreferences: { markReadOnOpen: "never" },
    compose: { identities: IDENTITIES, drafts: [draft], ...compose },
    stage19: { lists: [TEAM] },
    ...(hold && { hold }),
    ...(fail && { fail }),
  });
  const app = renderApp();
  await screen.findByRole("button", { name: "New message" });
  act(() => {
    openComposer({ kind: "draft", draftId: draft.id, draft });
  });
  await screen.findByLabelText("Subject");
  return { core, draft, items, ...app };
}

const body = () => screen.getByTestId<HTMLTextAreaElement>("composer-text-body");
const seq = () => useComposerStore.getState().session?.seq;
const pause = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 50)));

describe("sending waits until the mail is whole", () => {
  it("a dropped file still on its way goes out with the mail, by button and by shortcut", async () => {
    const upload = holdFirstAnswer("add_uploaded_attachments");
    const { core, draft } = await setup({ hold: upload.hold });
    dropFiles(screen.getByTestId("composer"), fileTransfer([new File(["x"], "plan.pdf", { type: "application/pdf" })]));
    fireEvent.keyDown(body(), { key: "Enter", metaKey: true });
    await pause();
    expect(core.callsOf("send_draft")).toHaveLength(0);
    expect(screen.getByTestId("composer-send").textContent).toBe("Sending…");
    upload.release();
    await waitFor(() => {
      expect(core.callsOf("send_draft")).toHaveLength(1);
    });
    const names = core.calls.map((c) => c.cmd);
    expect(names.lastIndexOf("save_draft")).toBeLessThan(names.indexOf("send_draft"));
    expect(core.compose.drafts.get(draft.id)?.attachments.map((a) => a.fileName)).toEqual(["plan.pdf"]);
  });

  it("“Send later” waits too", async () => {
    const upload = holdFirstAnswer("add_uploaded_attachments");
    const { core, user } = await setup({ hold: upload.hold });
    dropFiles(screen.getByTestId("composer"), fileTransfer([new File(["x"], "plan.pdf", { type: "application/pdf" })]));
    const menu = await openComposerMenu(user, "composer-send-later");
    await user.click(within(menu).getAllByTestId(/^send-later-preset-/)[0]!);
    await pause();
    expect(core.callsOf("schedule_send")).toHaveLength(0);
    upload.release();
    await waitFor(() => {
      expect(core.callsOf("schedule_send")).toHaveLength(1);
    });
  });

  it("a file that fails meanwhile stops the send and says why", async () => {
    const upload = holdFirstAnswer("begin_file_upload");
    const { core, user } = await setup({
      hold: upload.hold,
      fail: (cmd) => (cmd === "add_uploaded_attachments" ? ipcError("internal") : undefined),
    });
    dropFiles(screen.getByTestId("composer"), fileTransfer([new File(["x"], "plan.pdf", { type: "application/pdf" })]));
    await user.click(screen.getByTestId("composer-send"));
    upload.release();
    await screen.findByTestId("composer-send-error");
    expect(screen.getByTestId("composer-action-error")).toBeTruthy();
    expect(core.callsOf("send_draft")).toHaveLength(0);
    expect(screen.getByTestId("composer-send").hasAttribute("disabled")).toBe(false);
  });

  it("closing takes a waiting send back and keeps the composer; nothing is sent", async () => {
    const upload = holdFirstAnswer("add_uploaded_attachments");
    const { core, user } = await setup({ hold: upload.hold });
    dropFiles(screen.getByTestId("composer"), fileTransfer([new File(["x"], "plan.pdf", { type: "application/pdf" })]));
    await user.click(screen.getByTestId("composer-send"));
    await user.click(screen.getByTestId("composer-close"));
    expect(screen.getByTestId("composer-send").textContent).toBe("Send");
    upload.release();
    await pause();
    expect(core.callsOf("send_draft")).toHaveLength(0);
    expect(screen.getByTestId("composer")).toBeTruthy();
  });

  it("Cmd+Enter on a suggested group takes the group; a send then waits for its members", async () => {
    const group = holdFirstAnswer("get_contact_list");
    const { core, user } = await setup({ hold: group.hold });
    const to = screen.getByRole("combobox", { name: "To" });
    await user.type(to, "tea");
    await screen.findByTestId("recipient-group-suggestion");
    fireEvent.keyDown(to, { key: "Enter", metaKey: true });
    await pause();
    expect(screen.getByTestId("composer-send").textContent, "taking a suggestion does not send").toBe("Send");
    fireEvent.keyDown(to, { key: "Enter", metaKey: true });
    await pause();
    expect(core.callsOf("send_draft")).toHaveLength(0);
    group.release();
    await waitFor(() => {
      expect(core.callsOf("send_draft")).toHaveLength(1);
    });
    expect((core.callsOf("save_draft").at(-1)?.["update"] as DraftUpdate).to.map((a) => a.email)).toEqual([
      "grace@example.org",
      "lin@example.net",
      "zoe@example.net",
    ]);
  });

  it("a group that cannot be read stops the send", async () => {
    const reminder = { asked: 0 };
    const { core, user } = await setup({
      fail: (cmd) => {
        if (cmd === "check_attachment_reminder") reminder.asked += 1;
        return cmd === "get_contact_list" ? ipcError("internal") : undefined;
      },
    });
    const to = screen.getByRole("combobox", { name: "To" });
    await user.type(to, "tea");
    await screen.findByTestId("recipient-group-suggestion");
    act(() => {
      fireEvent.keyDown(to, { key: "Enter" });
      fireEvent.keyDown(body(), { key: "Enter", metaKey: true });
    });
    await screen.findByTestId("composer-send-error");
    expect(screen.getByTestId("recipient-group-error")).toBeTruthy();
    expect(core.callsOf("send_draft")).toHaveLength(0);
    expect(reminder.asked).toBe(0);
  });

  it("a failed move to another sender does not send from the old one", async () => {
    const move = holdFirstAnswer("set_draft_sender");
    const { core, user } = await setup({
      hold: move.hold,
      fail: (cmd) => (cmd === "set_draft_sender" ? ipcError("read_only") : undefined),
    });
    await screen.findByTestId("composer-identity");
    const menu = await openComposerMenu(user, "composer-identity");
    act(() => {
      fireEvent.click(menuEntry(menu, "Ada at work · ada@work.test"));
      fireEvent.keyDown(body(), { key: "Enter", metaKey: true });
    });
    move.release();
    await screen.findByTestId("composer-sender-error");
    await screen.findByTestId("composer-send-error");
    expect(core.callsOf("send_draft")).toHaveLength(0);
    expect(screen.getByTestId("composer")).toBeTruthy();
  });
});

describe("one composer never ends another", () => {
  it("a send that ends after another message was opened leaves that one alone", async () => {
    const sending = holdFirstAnswer("send_draft");
    const { core, user } = await setup({ hold: sending.hold });
    await user.click(screen.getByTestId("composer-send"));
    await waitFor(() => {
      expect(core.callsOf("send_draft")).toHaveLength(1);
    });
    act(() => {
      openComposer({ kind: "new", accountId: ADA.id });
    });
    await waitFor(() => {
      expect(screen.getByLabelText<HTMLInputElement>("Subject").value).toBe("");
    });
    const second = seq();
    fireEvent.change(screen.getByLabelText("Subject"), { target: { value: "Zweite" } });
    sending.release();
    await screen.findByTestId("send-notice");
    expect(seq()).toBe(second);
    expect(screen.getByLabelText<HTMLInputElement>("Subject").value).toBe("Zweite");
  });

  it("a send that fails after its form is gone says so in the notices", async () => {
    const saving = holdFirstAnswer("check_attachment_reminder");
    const { core, user } = await setup({
      hold: saving.hold,
      fail: (cmd) => (cmd === "send_draft" ? ipcError("read_only") : undefined),
    });
    await user.click(screen.getByTestId("composer-send"));
    await waitFor(() => {
      expect(core.callsOf("check_attachment_reminder")).toHaveLength(1);
    });
    act(() => {
      openComposer({ kind: "new", accountId: ADA.id });
    });
    await pause();
    saving.release();
    const problem = await screen.findByTestId("composer-problem");
    expect(problem.textContent).toContain("The message was not sent. It is kept as a draft.");
    expect(screen.queryByTestId("composer-send-error")).toBeNull();
  });

  it("a missing attachment noticed after the form is gone stops the send and says so", async () => {
    const asking = holdFirstAnswer("check_attachment_reminder");
    const { core, user } = await setup({ hold: asking.hold, compose: { attachmentReminder: { "*": "attached" } } });
    await user.click(screen.getByTestId("composer-send"));
    await waitFor(() => {
      expect(core.callsOf("check_attachment_reminder")).toHaveLength(1);
    });
    act(() => {
      openComposer({ kind: "new", accountId: ADA.id });
    });
    await pause();
    asking.release();
    const problem = await screen.findByTestId("composer-problem");
    expect(problem.textContent).toContain("mentions an attachment");
    expect(core.callsOf("send_draft")).toHaveLength(0);
  });
});

describe("closing never loses text", () => {
  it("stays open with the reason while the draft cannot be saved, and closes once it can", async () => {
    let broken = true;
    const { core, user, draft } = await setup({ fail: (cmd) => (cmd === "save_draft" && broken ? ipcError("internal") : undefined) });
    fireEvent.change(body(), { target: { value: "Wichtig" } });
    await user.click(screen.getByTestId("composer-close"));
    await screen.findByTestId("composer-save-error");
    await pause();
    expect(body().value).toBe("Wichtig");
    expect(core.callsOf("close_draft")).toHaveLength(0);
    broken = false;
    await user.click(screen.getByTestId("composer-close"));
    await waitFor(() => {
      expect(screen.queryByTestId("composer")).toBeNull();
    });
    expect(core.compose.drafts.get(draft.id)?.bodyText).toBe("Wichtig");
  });

  it("still closes when only the server copy fails, and says so", async () => {
    const { user } = await setup({ fail: (cmd) => (cmd === "close_draft" ? ipcError("internal") : undefined) });
    await user.click(screen.getByTestId("composer-close"));
    await waitFor(() => {
      expect(screen.queryByTestId("composer")).toBeNull();
    });
    expect((await screen.findByTestId("composer-problem")).textContent).toContain("It is kept on this device.");
  });
});

describe("a dialog's keys are its own", () => {
  const KEYS = ["Delete", "Backspace", "#", "e"];

  it("no key pressed in “Discard draft?” acts on the mail behind it, also with the focus lost", async () => {
    const { core, user } = await setup();
    await user.click(screen.getByTestId("composer-discard"));
    const dialog = await screen.findByTestId("composer-confirm-discard");
    for (const key of KEYS) {
      fireEvent.keyDown(within(dialog).getByTestId("confirm-dialog-cancel"), { key });
      fireEvent.keyDown(document.body, { key });
    }
    await pause();
    expect(core.callsOf("apply_action")).toEqual([]);
    expect(useNoticeStore.getState().notices).toEqual([]);
    fireEvent.keyDown(document.body, { key: "Escape" });
    await waitFor(() => {
      expect(screen.queryByTestId("composer-confirm-discard")).toBeNull();
    });
  });

  it("nor one pressed on a button of the redirect dialog", async () => {
    const { core, items } = await setup();
    const id = items[0]?.id ?? 0;
    // The mail behind it is selected, so a shortcut would have something to act on.
    await screen.findByRole("option", { selected: true });
    act(() => {
      useRedirectStore.setState({ target: { accountId: ADA.id, messageId: id } });
    });
    const cancel = await screen.findByTestId("redirect-cancel");
    for (const key of KEYS) {
      fireEvent.keyDown(cancel, { key });
      fireEvent.keyDown(document.body, { key });
    }
    await pause();
    expect(core.callsOf("apply_action")).toEqual([]);
    fireEvent.keyDown(cancel, { key: "Escape" });
    expect(screen.queryByTestId("redirect-dialog")).toBeNull();
  });
});
