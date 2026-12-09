import { act, screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useComposerStore } from "../src/stores/composer";
import { useUiStore } from "../src/stores/ui";
import { makeDraft, makeIdentity, type ComposeFakeOptions } from "./support/compose";
import { makeSignature } from "./support/snippets";
import { menuEntries, menuEntry, openComposerMenu } from "./support/composerMenus";
import { ipcError, makeAccount, makeMessages, makeView, mockCore, standardMailboxes, type Failure } from "./support/core";
import { renderApp } from "./support/render";

// Stage 29, item 1 (decision 0097): "From" lists the sender addresses of every account, grouped by
// account (name and colour, in the sidebar's order, the default first). Choosing one of another
// account moves the draft there through the core; a read-only account's addresses are shown but
// cannot be chosen, and say where writing is allowed. With one address in all, a plain chip.

const ADA = makeAccount({ id: "11111111-1111-4111-8111-111111111111", email: "ada@vicemail.test", displayName: "Privat", writesEnabled: true, color: 2 });
const WORK = makeAccount({ id: "22222222-2222-4222-8222-222222222222", email: "ada@work.test", displayName: "", writesEnabled: true, color: 5 });
const CLUB = makeAccount({ id: "33333333-3333-4333-8333-333333333333", email: "ada@club.test", displayName: "Verein", writesEnabled: false, color: 7 });
const GRACE = { name: "Grace Hopper", email: "grace@example.org" };

const IDENTITIES = {
  [ADA.id]: [
    makeIdentity({ id: 1, accountId: ADA.id, email: "ada@vicemail.test", name: "Ada Lovelace" }),
    makeIdentity({ id: 2, accountId: ADA.id, email: "ada@alias.test", name: "Ada (alias)", isDefault: false }),
  ],
  [WORK.id]: [makeIdentity({ id: 11, accountId: WORK.id, email: "ada@work.test", name: "Ada at work" })],
  [CLUB.id]: [makeIdentity({ id: 21, accountId: CLUB.id, email: "ada@club.test", name: "Ada (club)" })],
};

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  useComposerStore.setState({ session: null, openDraftId: null, sends: [], problems: [] });
  const rects = () => Object.assign([], { item: () => null }) as unknown as DOMRectList;
  document.elementFromPoint = () => null;
  Range.prototype.getClientRects = rects;
  Range.prototype.getBoundingClientRect = () => new DOMRect();
  (Text.prototype as unknown as { getClientRects: () => DOMRectList }).getClientRects = rects;
});

afterEach(() => {
  const doc = document as unknown as Record<string, unknown>;
  delete doc["elementFromPoint"];
  delete (Range.prototype as unknown as Record<string, unknown>)["getClientRects"];
  delete (Range.prototype as unknown as Record<string, unknown>)["getBoundingClientRect"];
  delete (Text.prototype as unknown as Record<string, unknown>)["getClientRects"];
});

const SIGNATURES = [
  makeSignature({ id: "sig-ada", name: "Ada", html: "<p>Ada privat</p>", text: "Ada privat" }),
  makeSignature({ id: "sig-work", name: "Work", html: "<p>Ada at work</p>", text: "Ada at work" }),
];

function setup({
  accounts = [ADA, WORK, CLUB],
  compose = {},
  signatures = [],
  fail,
}: {
  accounts?: ReturnType<typeof makeAccount>[];
  compose?: ComposeFakeOptions;
  signatures?: ReturnType<typeof makeSignature>[];
  fail?: (cmd: string) => Failure | undefined;
} = {}) {
  const items = makeMessages(2);
  const core = mockCore({
    accounts,
    mailboxes: standardMailboxes(),
    messages: { 1: items },
    views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
    readingPreferences: { markReadOnOpen: "never" },
    compose: { identities: IDENTITIES, ...compose },
    snippets: { signatures },
    ...(fail && { fail }),
  });
  return { core, ...renderApp() };
}

async function openDraft(draft: ReturnType<typeof makeDraft>) {
  await screen.findByRole("button", { name: "New message" });
  act(() => {
    useComposerStore.getState().open({ kind: "draft", draftId: draft.id, draft });
  });
  await screen.findByLabelText("Subject");
  return screen.getByTestId("composer");
}

/** Opens "From" once the addresses are loaded. */
async function openFrom(user: ReturnType<typeof setup>["user"]): Promise<HTMLElement> {
  await within(screen.getByTestId("composer")).findByTestId("composer-identity");
  return openComposerMenu(user, "composer-identity");
}

/** The groups of the open "From" menu: label, colour, note and entries (name, checked, disabled). */
function groups(menu: HTMLElement) {
  return [...menu.querySelectorAll<HTMLElement>('[role="group"]')].map((group) => {
    const labelId = group.getAttribute("aria-labelledby");
    const label = labelId ? document.getElementById(labelId) : null;
    const noteId = group.getAttribute("aria-describedby");
    return {
      label: label?.textContent ?? null,
      color: label?.querySelector("[data-color]")?.getAttribute("data-color") ?? null,
      note: noteId ? (document.getElementById(noteId)?.textContent ?? null) : null,
      entries: menuEntries(group).map((entry) => [entry.textContent, entry.getAttribute("aria-checked"), entry.getAttribute("aria-disabled") === "true"]),
    };
  });
}

async function violations(): Promise<string[]> {
  const results = await axe.run(document.body, {
    resultTypes: ["violations"],
    iframes: false,
    rules: { "color-contrast": { enabled: false } },
  });
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

describe("From with the addresses of every account (decision 0097)", () => {
  it("lists every account's addresses grouped by account, read-only ones shown but not selectable", async () => {
    const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Plan" });
    const { user } = setup({ compose: { drafts: [draft] } });
    const card = await openDraft(draft);
    const chip = await within(card).findByTestId("composer-identity");
    expect(chip.getAttribute("aria-label")).toBe("From: Ada Lovelace · ada@vicemail.test");
    expect(within(chip).getByTestId("composer-identity-color").getAttribute("data-color")).toBe("2");

    const menu = await openFrom(user);
    expect(groups(menu)).toEqual([
      {
        label: "Privat",
        color: "2",
        note: null,
        entries: [
          ["Ada Lovelace · ada@vicemail.test", "true", false],
          ["Ada (alias) · ada@alias.test", "false", false],
        ],
      },
      // No list name: the address, as in the sidebar.
      { label: "ada@work.test", color: "5", note: null, entries: [["Ada at work · ada@work.test", "false", false]] },
      {
        label: "Verein",
        color: "7",
        note: "Read only. To send from it, turn on “Allow changes” under Settings → Accounts.",
        entries: [["Ada (club) · ada@club.test", "false", true]],
      },
    ]);
    // The read-only entry says why it cannot be chosen, to screen readers too.
    const club = menuEntry(menu, "Ada (club) · ada@club.test");
    const described = (club.getAttribute("aria-describedby") ?? "").split(" ").map((id) => document.getElementById(id)?.textContent);
    expect(described).toContain("Read only. To send from it, turn on “Allow changes” under Settings → Accounts.");
    expect(await violations()).toEqual([]);
  });

  it("follows the order of the sidebar and puts each account's default first", async () => {
    const identities = {
      ...IDENTITIES,
      [ADA.id]: [
        makeIdentity({ id: 2, accountId: ADA.id, email: "ada@alias.test", name: "Ada (alias)", isDefault: false }),
        makeIdentity({ id: 1, accountId: ADA.id, email: "ada@vicemail.test", name: "Ada Lovelace", isDefault: true }),
      ],
    };
    const draft = makeDraft({ accountId: WORK.id, identityId: 11, to: [GRACE], subject: "Order" });
    // The core lists accounts and identities in this order (sidebar order, default first).
    const { user } = setup({ accounts: [WORK, ADA, CLUB], compose: { drafts: [draft], identities } });
    await openDraft(draft);
    const menu = await openFrom(user);
    expect(groups(menu).map((group) => group.label)).toEqual(["ada@work.test", "Privat", "Verein"]);
    // The menu opens on the checked address.
    await waitFor(() => {
      expect(document.activeElement?.textContent).toBe("Ada at work · ada@work.test");
    });
  });

  it("moves the draft when an address of another account is chosen; the signature follows it", async () => {
    const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Moving", format: "text", bodyText: "Hello" });
    const identities = {
      ...IDENTITIES,
      [ADA.id]: IDENTITIES[ADA.id]!.map((i) => (i.id === 1 ? { ...i, signatureNew: "sig-ada" } : i)),
      [WORK.id]: IDENTITIES[WORK.id]!.map((i) => ({ ...i, signatureNew: "sig-work" })),
    };
    const { core, user } = setup({ compose: { drafts: [draft], identities }, signatures: SIGNATURES });
    const card = await openDraft(draft);
    expect((await within(card).findByTestId("composer-signature")).textContent).toBe("-- \nAda privat");
    // Typed just before: saved to the old account first, then the move.
    await user.type(within(card).getByTestId("composer-text-body"), ", Grace");
    const menu = await openFrom(user);
    await user.click(menuEntry(menu, "Ada at work · ada@work.test"));
    await waitFor(() => {
      expect(core.callsOf("set_draft_sender")).toEqual([{ draftId: draft.id, identityId: 11 }]);
    });
    const saves = core.callsOf("save_draft");
    expect(saves.at(-1)?.["update"]).toMatchObject({ identityId: 1, bodyText: "Hello, Grace" });
    const chip = within(card).getByTestId("composer-identity");
    await waitFor(() => {
      expect(chip.getAttribute("aria-label")).toBe("From: Ada at work · ada@work.test");
    });
    expect(within(chip).getByTestId("composer-identity-color").getAttribute("data-color")).toBe("5");
    // The new address's default signature (none was chosen in the draft).
    expect(within(card).getByTestId("composer-signature").textContent).toBe("-- \nAda at work");
    // Written on afterwards: saved with the new address, in the new account.
    await user.type(within(card).getByTestId("composer-text-body"), "!");
    await user.click(within(card).getByLabelText("Subject"));
    await waitFor(() => {
      expect(core.callsOf("save_draft").at(-1)?.["update"]).toMatchObject({ identityId: 11, bodyText: "Hello, Grace!" });
    });
    expect(core.compose.drafts.get(draft.id)?.accountId).toBe(WORK.id);
    // Another address of the same account is a field of the draft: no move.
    expect(core.callsOf("set_draft_sender")).toHaveLength(1);
  });

  it("keeps a signature the draft chose when it moves", async () => {
    const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Chosen", format: "text", signatureId: "sig-ada" });
    const identities = { ...IDENTITIES, [WORK.id]: IDENTITIES[WORK.id]!.map((i) => ({ ...i, signatureNew: "sig-work" })) };
    const { core, user } = setup({ compose: { drafts: [draft], identities }, signatures: SIGNATURES });
    const card = await openDraft(draft);
    const menu = await openFrom(user);
    await user.click(menuEntry(menu, "Ada at work · ada@work.test"));
    await waitFor(() => {
      expect(core.callsOf("set_draft_sender")).toHaveLength(1);
    });
    await waitFor(() => {
      expect(within(card).getByTestId("composer-identity").getAttribute("aria-label")).toBe("From: Ada at work · ada@work.test");
    });
    expect(within(card).getByTestId("composer-signature").textContent).toBe("-- \nAda privat");
  });

  it("does nothing on a read-only account's address and shows the core's refusal with a way to allow writing", async () => {
    const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Refused" });
    // The list said WORK may write; meanwhile it may not (the core refuses).
    const { core, user } = setup({
      compose: { drafts: [draft] },
      fail: (cmd) => (cmd === "set_draft_sender" ? ipcError("read_only", `account ${WORK.id}`) : undefined),
    });
    const card = await openDraft(draft);
    let menu = await openFrom(user);
    // A read-only account's address: nothing happens, the menu stays open.
    await user.click(menuEntry(menu, "Ada (club) · ada@club.test"));
    expect(core.callsOf("set_draft_sender")).toHaveLength(0);
    // Stage 29 (decision 0098): the menu lies in the body, not in the card.
    expect(screen.getByTestId("composer-identity-menu")).toBe(menu);
    await user.keyboard("{Escape}");
    menu = await openFrom(user);
    await user.click(menuEntry(menu, "Ada at work · ada@work.test"));
    const error = await within(card).findByTestId("composer-sender-error");
    expect(error.textContent).toContain("The draft could not change to this sender address.");
    // It stays where it was.
    expect(within(card).getByTestId("composer-identity").getAttribute("aria-label")).toBe("From: Ada Lovelace · ada@vicemail.test");
    await user.click(within(error).getByTestId("composer-sender-allow"));
    expect(useUiStore.getState().accountsPage).toEqual({ kind: "account", accountId: WORK.id });
  });

  it("shows a plain chip without a menu when there is one address in all", async () => {
    const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Alone" });
    setup({ accounts: [ADA], compose: { drafts: [draft], identities: { [ADA.id]: [IDENTITIES[ADA.id]![0]!] } } });
    const card = await openDraft(draft);
    const single = await within(card).findByTestId("composer-identity-single");
    expect(single.textContent).toBe("Ada Lovelace · ada@vicemail.test");
    expect(within(card).queryByTestId("composer-identity")).toBeNull();
  });

  it("offers the other accounts' addresses even with one address per account", async () => {
    const draft = makeDraft({ accountId: ADA.id, identityId: 1, to: [GRACE], subject: "Two" });
    const { user } = setup({ accounts: [ADA, WORK], compose: { drafts: [draft], identities: { [ADA.id]: [IDENTITIES[ADA.id]![0]!], [WORK.id]: IDENTITIES[WORK.id]! } } });
    await openDraft(draft);
    const menu = await openFrom(user);
    expect(groups(menu).map((group) => group.entries.map((entry) => entry[0]))).toEqual([["Ada Lovelace · ada@vicemail.test"], ["Ada at work · ada@work.test"]]);
  });
});
