import { screen, waitFor, within } from "@testing-library/react";
import axe from "axe-core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { accountFill } from "../src/features/accounts/accountColor";
import { rowCategoryOf } from "../src/features/comfort/rowCategory";
import { DEFAULT_LIST_TABLE } from "../src/features/views/table";
import type { InboxPage, MessageListItem } from "../src/services/ipc";
import { inboxSection, messageRow } from "./support/comfort";
import { makeAccount, makeMailbox, makeMessage, makeView, mockCore, standardMailboxes } from "./support/core";
import { optionName } from "./support/names";
import { renderApp } from "./support/render";
import { CONVERSATION_PREFERENCES } from "./support/uiPrefs";

/*
 * Stage 24, item 1 (decision 0089): in the inbox of an account and in the unified inbox,
 * notifications and newsletters look different from people's mail. Their rows get the category's
 * icon before the sender (bell, newspaper) and a quieter look (sender muted and regular, subject
 * never bold); unread keeps its dot. People's mail and important senders stay strong; the bundle
 * row has the same icon and look. The row's name says the category. With categories off nothing
 * changes.
 */

const ADA = makeAccount({ writesEnabled: true });
const WORK = makeAccount({ id: "33333333-3333-4333-8333-333333333333", email: "work@example.com", displayName: "Work", color: 3 });

const now = Date.now();
const at = (minutes: number) => now - minutes * 60_000;

const PERSON_UNREAD = makeMessage({ id: 2000, subject: "Lunch on Friday", from: { name: "Grace Hopper", email: "grace@example.org" }, unread: true, date: at(1) });
const PERSON_READ = makeMessage({ id: 1990, subject: "Minutes", from: { name: "Edsger Dijkstra", email: "edsger@example.org" }, date: at(2) });
const NOTE_UNREAD = makeMessage({
  id: 1980,
  subject: "Standup at 10:00",
  from: { name: "Calendar", email: "calendar-notification@example.com" },
  category: "notification",
  unread: true,
  date: at(3),
});
const NOTE_READ = makeMessage({ id: 1970, subject: "Build passed", from: { name: "CI", email: "ci@example.com" }, category: "notification", date: at(4) });
const NEWS_UNREAD = makeMessage({
  id: 1960,
  subject: "This week in Rust",
  from: { name: "The Weekly", email: "news@weekly.example" },
  category: "newsletter",
  unread: true,
  date: at(5),
});
const NEWS_READ = makeMessage({ id: 1950, subject: "Offers", from: { name: "Shop", email: "news@shop.example" }, category: "newsletter", date: at(6) });
/** A notification of an important sender: strong like people's mail. */
const VIP_NOTE = makeMessage({
  id: 1940,
  subject: "Server down",
  from: { name: "Ops", email: "ops@example.com" },
  category: "notification",
  important: true,
  unread: true,
  date: at(7),
});
const ALL = [PERSON_UNREAD, PERSON_READ, NOTE_UNREAD, NOTE_READ, NEWS_UNREAD, NEWS_READ, VIP_NOTE];

/** The sorted inbox as the core sends it with bundling off for both categories: one row each. */
function page(items: readonly MessageListItem[], categories = true): InboxPage {
  return { rows: items.map((item) => messageRow(item)), nextCursor: null, top: null, categories, conversations: [] };
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(800);
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

/** The list measures its width through a ResizeObserver: report one at once. */
function listWidth(width: number) {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      constructor(private readonly callback: ResizeObserverCallback) {}
      observe() {
        this.callback([], this);
      }
      unobserve() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(width);
}

type Options = NonNullable<Parameters<typeof mockCore>[0]>;

function inbox(items: readonly MessageListItem[], extra: Options = {}) {
  const core = mockCore({
    accounts: [ADA],
    mailboxes: standardMailboxes(),
    messages: { 1: [...items] },
    views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
    readingPreferences: { markReadOnOpen: "never" },
    comfort: { inboxPages: { 1: [page(items)] } },
    ...extra,
  });
  return { core, ...renderApp() };
}

const classes = (element: Element | null | undefined) => (element?.getAttribute("class") ?? "").split(/\s+/);

async function seriousFindings(): Promise<string[]> {
  const results = await axe.run(document.body, { resultTypes: ["violations"], iframes: false, rules: { "color-contrast": { enabled: false } } });
  return results.violations
    .filter((violation) => violation.impact === "serious" || violation.impact === "critical")
    .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
}

async function rowsOf(list: HTMLElement, count: number, role: "option" | "treeitem" = "option") {
  await waitFor(() => {
    expect(within(list).getAllByRole(role).length).toBeGreaterThanOrEqual(count);
  });
  return within(list).getAllByRole(role);
}

function rowWith(rows: readonly HTMLElement[], subject: string): HTMLElement {
  const row = rows.find((option) => optionName(option).includes(`, ${subject},`));
  if (!row) throw new Error(`no row ${subject}: ${rows.map((option) => optionName(option)).join(" | ")}`);
  return row;
}

/** What a row draws for its category: the icon's category, the sender's and subject's classes. */
function look(row: HTMLElement) {
  return {
    icon: within(row).queryByTestId("row-category")?.getAttribute("data-category") ?? null,
    sender: classes(within(row).getByTestId("row-sender")),
    subject: classes(within(row).getByTestId("row-subject")),
    dot: within(row).queryByTestId("row-unread-dot") !== null,
  };
}

const STRONG_WEIGHTS = ["font-bold", "font-semibold", "font-medium"];

function expectQuiet(row: HTMLElement, category: "notification" | "newsletter", unread: boolean) {
  const drawn = look(row);
  expect(drawn.icon).toBe(category);
  // The sender muted and regular, unread or not.
  expect(drawn.sender).toEqual(expect.arrayContaining(["font-regular", "text-secondary"]));
  expect(drawn.sender).not.toEqual(expect.arrayContaining([expect.stringMatching(/^font-(bold|semibold|medium)$/)]));
  // The subject never bolder than regular; unread in the primary text, read muted.
  for (const weight of STRONG_WEIGHTS) expect(drawn.subject).not.toContain(weight);
  expect(drawn.subject).toContain(unread ? "text-primary" : "text-secondary");
  // Unread keeps its dot.
  expect(drawn.dot).toBe(unread);
}

function expectStrong(row: HTMLElement, unread: boolean) {
  const drawn = look(row);
  expect(drawn.icon).toBeNull();
  expect(drawn.sender).toEqual(expect.arrayContaining(["text-primary", unread ? "font-bold" : "font-semibold"]));
  expect(drawn.subject).toContain("text-primary");
  if (unread) expect(drawn.subject).toContain("font-semibold");
  expect(drawn.dot).toBe(unread);
}

describe("rows of notifications and newsletters (stage 24, decision 0089)", () => {
  it("rowCategoryOf: notifications and newsletters, but not people, unsorted mail or important senders", () => {
    expect(rowCategoryOf(NOTE_UNREAD)).toBe("notification");
    expect(rowCategoryOf(NEWS_READ)).toBe("newsletter");
    expect(rowCategoryOf(PERSON_READ)).toBeNull();
    expect(rowCategoryOf({ ...PERSON_READ, category: "person" })).toBeNull();
    expect(rowCategoryOf(VIP_NOTE)).toBeNull();
  });

  it("are quiet with their icon in the inbox; people and important senders stay strong; the name says the category", async () => {
    const { core } = inbox(ALL);
    const list = await screen.findByRole("listbox", { name: "Messages in Inbox" });
    const rows = await rowsOf(list, ALL.length);
    await waitFor(() => {
      expect(within(rowWith(rows, "Standup at 10:00")).queryByTestId("row-category")).not.toBeNull();
    });
    expect(core.callsOf("get_inbox_settings").length).toBeGreaterThan(0);

    expectStrong(rowWith(rows, "Lunch on Friday"), true);
    expectStrong(rowWith(rows, "Minutes"), false);
    expectQuiet(rowWith(rows, "Standup at 10:00"), "notification", true);
    expectQuiet(rowWith(rows, "Build passed"), "notification", false);
    expectQuiet(rowWith(rows, "This week in Rust"), "newsletter", true);
    expectQuiet(rowWith(rows, "Offers"), "newsletter", false);
    // An important sender's notification stays strong, whatever its category.
    expectStrong(rowWith(rows, "Server down"), true);

    // The icon before the sender, in the sender's column, as large and fine as the row's symbols;
    // its tooltip names the category.
    const note = rowWith(rows, "Standup at 10:00");
    const icon = within(note).getByTestId("row-category");
    const sender = within(note).getByTestId("row-sender");
    expect(icon.parentElement).toBe(sender.parentElement);
    expect(icon.compareDocumentPosition(sender) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(icon.title).toBe("Notification");
    expect(icon.getAttribute("aria-hidden")).toBe("true");
    const svg = icon.querySelector("svg");
    expect(classes(svg)).toEqual(expect.arrayContaining(["size-(--ui-icon-small)", "text-tertiary"]));
    expect(svg?.getAttribute("stroke-width")).toBe("1.75");
    expect(within(rowWith(rows, "Offers")).getByTestId("row-category").title).toBe("Newsletter");

    // Not only the icon: the row's name says the category in words, after its state.
    expect(optionName(note)).toMatch(/^Unread, Notification, Calendar, Standup at 10:00, /);
    expect(optionName(rowWith(rows, "Build passed"))).toMatch(/^Notification, CI, Build passed, /);
    expect(optionName(rowWith(rows, "This week in Rust"))).toMatch(/^Unread, Newsletter, The Weekly, /);
    expect(optionName(rowWith(rows, "Lunch on Friday"))).toMatch(/^Unread, Grace Hopper, Lunch on Friday, /);
    expect(optionName(rowWith(rows, "Server down"))).not.toMatch(/Notification/);
    expect(await seriousFindings()).toEqual([]);
  });

  it("change nothing while categories are off, and show as soon as they are on again", async () => {
    const { core, user } = inbox(ALL, {
      comfort: {
        inboxSettings: { categories: false, bundleNotifications: true, bundleNewsletters: true },
        inboxPages: { 1: [page(ALL, false)] },
      },
    });
    const list = await screen.findByRole("listbox", { name: "Messages in Inbox" });
    const rows = await rowsOf(list, ALL.length);
    // The settings answered: still strong, without an icon.
    await waitFor(() => {
      expect(within(list).getAllByTestId("row-sender").length).toBe(ALL.length);
    });
    expectStrong(rowWith(rows, "Standup at 10:00"), true);
    expectStrong(rowWith(rows, "Build passed"), false);
    expectStrong(rowWith(rows, "This week in Rust"), true);
    expect(within(list).queryAllByTestId("row-category")).toEqual([]);
    expect(optionName(rowWith(rows, "Standup at 10:00"))).toMatch(/^Unread, Calendar, Standup at 10:00, /);

    // Settings → Inbox → "Sort the inbox" on: the same rows take their look at once.
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await user.click(screen.getByRole("tab", { name: "Inbox" }));
    const sorting = await screen.findByRole("switch", { name: "Sort the inbox" });
    // Off as stored: the list above had the answer, not a missing one.
    await waitFor(() => {
      expect(sorting.getAttribute("aria-checked")).toBe("false");
    });
    await user.click(sorting);
    await waitFor(() => {
      expect(core.callsOf("set_inbox_settings").at(-1)).toMatchObject({ settings: { categories: true } });
    });
    await user.click(screen.getByRole("button", { name: "Inbox" }));
    const again = await screen.findByRole("listbox", { name: "Messages in Inbox" });
    await waitFor(() => {
      expect(within(again).getAllByTestId("row-category")).toHaveLength(4);
    });
    expectQuiet(rowWith(within(again).getAllByRole("option"), "Standup at 10:00"), "notification", true);
  });

  it("the bundle row has the same icon and quiet look, and its unfolded members too", async () => {
    const section = inboxSection(NOTE_UNREAD.date);
    const bundled: InboxPage = {
      rows: [
        messageRow(PERSON_UNREAD),
        {
          kind: "bundle",
          summary: {
            key: { category: "notification", section: section.start },
            count: 2,
            unread: 1,
            senders: [
              { sender: { name: "Calendar", email: "calendar-notification@example.com" }, count: 1, unread: 1 },
              { sender: { name: "CI", email: "ci@example.com" }, count: 1, unread: 0 },
            ],
          },
          section,
          members: [NOTE_UNREAD, NOTE_READ],
        },
        {
          kind: "bundle",
          summary: {
            key: { category: "newsletter", section: section.start },
            count: 2,
            unread: 0,
            senders: [{ sender: { name: "The Weekly", email: "news@weekly.example" }, count: 2, unread: 0 }],
          },
          section,
          members: [{ ...NEWS_UNREAD, unread: false }, NEWS_READ],
        },
      ],
      nextCursor: null,
      top: null,
      categories: true,
      conversations: [],
    };
    const items = [PERSON_UNREAD, NOTE_UNREAD, NOTE_READ, { ...NEWS_UNREAD, unread: false }, NEWS_READ];
    const { user } = inbox(items, { comfort: { inboxPages: { 1: [bundled] } } });
    const list = await screen.findByRole("listbox", { name: "Messages in Inbox" });
    const notifications = await within(list).findByRole("option", { name: "Notifications, 2 · 1 new, Calendar, CI, collapsed" });
    const newsletters = within(list).getByRole("option", { name: "Newsletters, 2, The Weekly 2, collapsed" });

    for (const [bundle, category, unread] of [
      [notifications, "notification", true],
      [newsletters, "newsletter", false],
    ] as const) {
      const icon = within(bundle).getByTestId("bundle-icon");
      expect(icon.getAttribute("data-category")).toBe(category);
      expect(classes(icon.querySelector("svg"))).toEqual(expect.arrayContaining(["size-(--ui-icon-small)", "text-tertiary"]));
      const name = within(bundle).getByTestId("bundle-name");
      expect(classes(name)).toEqual(expect.arrayContaining(["font-regular", "text-secondary"]));
      for (const weight of STRONG_WEIGHTS) expect(classes(name)).not.toContain(weight);
      // Unread shows in the dot, the counter and the unread sender's chip, not in bold type.
      expect(within(bundle).queryByTestId("bundle-unread-dot") !== null).toBe(unread);
      for (const chip of within(bundle).getAllByTestId("bundle-chip")) {
        for (const weight of STRONG_WEIGHTS) expect(classes(chip)).not.toContain(weight);
      }
    }
    const [calendarChip, ciChip] = within(notifications).getAllByTestId("bundle-chip");
    expect(classes(calendarChip)).toContain("text-primary");
    expect(classes(ciChip)).toContain("text-secondary");
    // People's mail beside it stays strong.
    expectStrong(rowWith(within(list).getAllByRole("option"), "Lunch on Friday"), true);

    await user.click(within(notifications).getByTestId("bundle-row"));
    await waitFor(() => {
      expect(within(list).getAllByRole("option").some((option) => optionName(option).includes("Standup at 10:00"))).toBe(true);
    });
    const members = within(list).getAllByRole("option");
    expectQuiet(rowWith(members, "Standup at 10:00"), "notification", true);
    expectQuiet(rowWith(members, "Build passed"), "notification", false);
    expect(await seriousFindings()).toEqual([]);
  });

  it("the table shows the icon and the quiet look in the sender's and subject's cells", async () => {
    inbox(ALL, { listViews: { table: { ...structuredClone(DEFAULT_LIST_TABLE), presentation: "table" } } });
    const list = await screen.findByRole("listbox", { name: "Messages in Inbox" });
    await waitFor(() => {
      expect(within(list).getAllByTestId("table-row")).toHaveLength(ALL.length);
    });
    await waitFor(() => {
      expect(within(list).getAllByTestId("row-category")).toHaveLength(4);
    });
    const rows = within(list).getAllByRole("option");
    const cells = (subject: string) => {
      const row = rowWith(rows, subject);
      const correspondent = within(row).getByTestId("cell-correspondent");
      const name = correspondent.querySelector("span.truncate");
      const subjectText = within(row).getByTestId("cell-subject").firstElementChild;
      return { correspondent, name, subjectText, icon: within(correspondent).queryByTestId("row-category") };
    };
    const note = cells("Standup at 10:00");
    expect(note.icon?.getAttribute("data-category")).toBe("notification");
    expect(note.icon?.compareDocumentPosition(note.name as Node) ?? 0).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(classes(note.name)).toEqual(expect.arrayContaining(["font-regular", "text-secondary"]));
    expect(classes(note.subjectText)).toContain("text-primary");
    expect(classes(note.subjectText)).not.toContain("font-semibold");
    const news = cells("Offers");
    expect(news.icon?.getAttribute("data-category")).toBe("newsletter");
    expect(classes(news.subjectText)).toContain("text-secondary");
    const person = cells("Lunch on Friday");
    expect(person.icon).toBeNull();
    expect(classes(person.name)).toEqual(expect.arrayContaining(["font-bold", "text-primary"]));
    expect(classes(person.subjectText)).toContain("font-semibold");
    expect(cells("Server down").icon).toBeNull();
    expect(optionName(rowWith(rows, "Standup at 10:00"))).toMatch(/^Unread, Notification, Calendar, /);
  });

  for (const density of ["comfortable", "compact"] as const) {
    it(`narrow ${density} rows put the icon before the sender on the first line`, async () => {
      listWidth(400);
      inbox(ALL, {
        ui: { layout: { readingPane: "right", density, sidebarExpanded: false, sidebarWidth: 240, listWidth: 384, listHeight: 320, contactPanel: true } },
      });
      const list = await screen.findByRole("listbox", { name: "Messages in Inbox" });
      await waitFor(() => {
        expect(document.documentElement.dataset["density"] ?? "comfortable").toBe(density);
        expect(within(list).getAllByTestId("row-category")).toHaveLength(4);
      });
      const row = rowWith(within(list).getAllByRole("option"), "Standup at 10:00");
      expect(classes(row.querySelector(".rounded-row"))).toContain("grid");
      const icon = within(row).getByTestId("row-category");
      // On the first line with the sender and the time, not on the subject's line.
      const firstLine = within(row).getByTestId("row-sender").parentElement?.parentElement;
      expect(firstLine?.contains(icon)).toBe(true);
      expect(firstLine?.querySelector("time")).not.toBeNull();
      expect(within(row).getByTestId("row-subject").parentElement?.contains(icon)).toBe(false);
      expectQuiet(row, "notification", true);
    });
  }

  it("conversation rows take the category of their row message, the one the core bundles by", async () => {
    const reply = makeMessage({ id: 1975, subject: "Re: Standup at 10:00", from: { name: "Grace Hopper", email: "grace@example.org" }, date: at(3.5) });
    inbox([NOTE_UNREAD, reply, PERSON_READ], {
      ui: { preferences: CONVERSATION_PREFERENCES },
      conversations: { threadOf: { [NOTE_UNREAD.id]: 9, [reply.id]: 9 } },
      comfort: { inboxPages: { 1: [page([NOTE_UNREAD, reply, PERSON_READ])] } },
    });
    const list = await screen.findByRole("tree", { name: "Messages in Inbox" });
    await waitFor(() => {
      expect(within(list).getAllByRole("treeitem")).toHaveLength(2);
      expect(within(list).getAllByTestId("row-category")).toHaveLength(1);
    });
    const rows = within(list).getAllByRole("treeitem");
    // The conversation stands at its newest message, the notification: it is quiet, with the
    // conversation's senders and size.
    const conversation = rows.find((row) => optionName(row).includes("1 reply"));
    expect(conversation).toBeDefined();
    expect(within(conversation as HTMLElement).getByTestId("row-category").getAttribute("data-category")).toBe("notification");
    expect(optionName(conversation)).toMatch(/^Unread, Notification, /);
    expectStrong(rowWith(rows, "Minutes"), false);
  });

  it("“Unread only” in the inbox keeps the look; other folders do not get it", async () => {
    const filed = makeMessage({ id: 1500, mailboxId: 5, subject: "Old notice", from: { name: "Calendar", email: "calendar-notification@example.com" }, category: "notification", unread: true, date: at(30) });
    const { core, user } = inbox(ALL, { parity: {}, messages: { 1: [...ALL], 5: [filed] } });
    await rowsOf(await screen.findByRole("listbox", { name: "Messages in Inbox" }), ALL.length);
    await user.click(screen.getByRole("button", { name: "Quick filter" }));
    await user.click(screen.getByRole("button", { name: "Unread" }));
    await waitFor(() => {
      expect(core.callsOf("list_inbox_filtered").at(-1)).toMatchObject({ filter: { kind: "unread" } });
    });
    const list = await screen.findByRole("listbox", { name: "Messages in Inbox" });
    await waitFor(() => {
      expect(within(list).getAllByRole("option")).toHaveLength(ALL.filter((item) => item.unread).length);
    });
    const rows = within(list).getAllByRole("option");
    expectQuiet(rowWith(rows, "Standup at 10:00"), "notification", true);
    expectQuiet(rowWith(rows, "This week in Rust"), "newsletter", true);
    expectStrong(rowWith(rows, "Lunch on Friday"), true);

    // A folder outside the inbox stays as it was: no icon, no quiet look.
    await user.click(await screen.findByTestId("rail-folders"));
    await user.click(await screen.findByTestId("mailbox-5"));
    const folder = await screen.findByRole("listbox", { name: "Messages in Projekte" });
    await waitFor(() => {
      expect(within(folder).getAllByRole("option")).toHaveLength(1);
    });
    expectStrong(within(folder).getAllByRole("option")[0] as HTMLElement, true);
  });

  it("the unified inbox shows the icons beside each account's stripe", async () => {
    const work = { ...NOTE_UNREAD, id: 3000, accountId: WORK.id, mailboxId: 20, subject: "Deploy finished", date: at(0.5) };
    const person = { ...PERSON_READ, id: 3001, accountId: WORK.id, mailboxId: 20, subject: "Budget", date: at(0.75) };
    const items = [work, person, PERSON_UNREAD, NOTE_UNREAD, NEWS_READ];
    mockCore({
      accounts: [ADA, WORK],
      mailboxes: [...standardMailboxes(), makeMailbox({ id: 20, accountId: WORK.id, path: "INBOX", role: "inbox", roleSource: "server" })],
      messages: { 1: [PERSON_UNREAD, NOTE_UNREAD, NEWS_READ], 20: [work, person] },
      views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
      readingPreferences: { markReadOnOpen: "never" },
      comfort: { inboxPages: { 1: [page(items)] } },
    });
    const { user } = renderApp();
    await screen.findByRole("listbox", { name: /^Messages in/ });
    await user.click(await screen.findByRole("button", { name: /^Show the inbox of/ }));
    const choices = await screen.findByRole("list", { name: "Show the inbox of" });
    await user.click(within(choices).getByRole("button", { name: "All accounts" }));
    const list = await screen.findByRole("listbox", { name: "Messages in All inboxes" });
    await waitFor(() => {
      expect(within(list).getAllByRole("option")).toHaveLength(items.length);
      expect(within(list).getAllByTestId("row-category")).toHaveLength(3);
    });
    const rows = within(list).getAllByRole("option");
    const deploy = rowWith(rows, "Deploy finished");
    expectQuiet(deploy, "notification", true);
    expectQuiet(rowWith(rows, "Offers"), "newsletter", false);
    expectStrong(rowWith(rows, "Budget"), false);
    // The account's stripe stays at the row's end, in its colour; the name says both.
    const stripe = within(deploy).getByTestId("row-account");
    expect(classes(stripe)).toContain(accountFill(WORK.color));
    expect(within(deploy).getByTestId("row-category").compareDocumentPosition(stripe) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(optionName(deploy)).toMatch(/^Unread, Notification, Calendar, Deploy finished, Account: Work, /);
    expect(await seriousFindings()).toEqual([]);
  });
});
