import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AXIS, createSwipeTracker, FULL, markOf, QUIET_MS, SLOP, type SwipeFrame, type SwipeHandlers, type SwipeRow, type SwipeStart } from "../src/features/messages/swipe/gesture";
import { useSwipeStore } from "../src/features/messages/swipe/preference";
import type { MailAction, MessageListItem, SwipeActions } from "../src/services/ipc";
import { useLayoutStore } from "../src/stores/layout";
import { makeAccount, makeMailbox, makeMessages, makeView, mockCore, standardMailboxes } from "./support/core";
import { optionName } from "./support/names";
import { toolbarAction } from "./support/reading";
import { renderApp } from "./support/render";
import { DEFAULT_UI_PREFERENCES } from "./support/uiPrefs";

/*
 * Stage 24 (decision 0090): two-finger swipes over list rows. The gesture's rules on their own
 * (`gesture.ts`: axis, mark, spring back, momentum, both sides), then in the list with the fake
 * core: the same actions, undo and read-only notice as the hover bar, the configured actions,
 * vertical scrolling untouched, and the motion of leaving rows (none under "reduce motion").
 */

const PLAN = { action: "archive", readOnly: false } as const;
const ROW: SwipeRow = { key: "row", width: 400, left: PLAN, right: { action: "toggleRead", readOnly: false } };
const MARK = markOf(ROW.width);

function tracker(start: SwipeStart = ROW) {
  const frames: SwipeFrame[] = [];
  const ends: { frame: SwipeFrame; commit: boolean }[] = [];
  const scrolled: number[] = [];
  const begin = vi.fn(() => start);
  const handlers: SwipeHandlers = {
    begin,
    move: (frame) => frames.push(frame),
    end: (frame, commit) => ends.push({ frame, commit }),
    scroll: (deltaY) => scrolled.push(deltaY),
  };
  const swipe = createSwipeTracker(handlers);
  const wheel = (deltaX: number, deltaY = 0, extra: { deltaMode?: number; modified?: boolean } = {}) =>
    swipe.wheel({ deltaX, deltaY, deltaMode: extra.deltaMode ?? 0, modified: extra.modified ?? false });
  return { swipe, wheel, frames, ends, scrolled, begin };
}

describe("the swipe gesture", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("takes only a clearly sideways start and keeps the axis until the gesture ends", () => {
    const t = tracker();
    // Mostly vertical: the browser scrolls, and the rest of this gesture is not looked at.
    expect(t.wheel(4, 4 / AXIS)).toBe(false);
    expect(t.wheel(30, 0)).toBe(false);
    expect(t.begin).not.toHaveBeenCalled();
    vi.advanceTimersByTime(QUIET_MS);
    // A new gesture, clearly sideways: taken from its first event on.
    expect(t.wheel(4, 1)).toBe(true);
    expect(t.begin).toHaveBeenCalledTimes(1);
    expect(t.frames.at(-1)).toMatchObject({ key: "row", offset: -4, side: "left", latched: false });
    // Up and down within the gesture do not scroll the list any more.
    expect(t.wheel(6, 2)).toBe(true);
    expect(t.scrolled).toEqual([]);
  });

  it("leaves modified wheels, line and page deltas and empty events to the browser", () => {
    const t = tracker();
    expect(t.wheel(40, 0, { modified: true })).toBe(false);
    vi.advanceTimersByTime(QUIET_MS);
    expect(t.wheel(3, 0, { deltaMode: 1 })).toBe(false);
    vi.advanceTimersByTime(QUIET_MS);
    expect(t.wheel(0, 0)).toBe(false);
    expect(t.begin).not.toHaveBeenCalled();
    // An empty event decides nothing: the next one starts the gesture.
    expect(t.wheel(5, 0)).toBe(true);
    expect(t.begin).toHaveBeenCalledTimes(1);
  });

  it("follows the deltas like scrolled content, latches at the mark, and runs only when let go past it", () => {
    const t = tracker();
    t.wheel(MARK / 2);
    t.wheel(MARK / 2 - 1);
    expect(t.frames.at(-1)).toMatchObject({ offset: -(MARK - 1), latched: false });
    t.wheel(1);
    expect(t.frames.at(-1)).toMatchObject({ offset: -MARK, latched: true, plan: PLAN });
    // A little back: still latched (no flicker at the mark); further back: not any more.
    t.wheel(-MARK * 0.1);
    expect(t.frames.at(-1)?.latched).toBe(true);
    t.wheel(-MARK * 0.2);
    expect(t.frames.at(-1)?.latched).toBe(false);
    expect(t.ends).toEqual([]);
    // Let go before the mark: the row springs back, nothing runs.
    vi.advanceTimersByTime(QUIET_MS);
    expect(t.ends).toHaveLength(1);
    expect(t.ends[0]?.commit).toBe(false);
    // Again, let go past it: it runs.
    t.wheel(MARK + 5);
    vi.advanceTimersByTime(QUIET_MS - 1);
    expect(t.ends).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(t.ends[1]).toMatchObject({ commit: true, frame: { side: "left", latched: true } });
  });

  it("runs a long swipe at once and swallows the momentum after it: one action, never a second row", () => {
    const t = tracker();
    for (let i = 0; i < 10; i += 1) t.wheel((MARK * FULL) / 8);
    expect(t.ends).toHaveLength(1);
    expect(t.ends[0]).toMatchObject({ commit: true, frame: { side: "left", latched: true } });
    // The momentum keeps coming (each well within the quiet time): kept from the browser, ignored.
    for (let i = 0; i < 40; i += 1) {
      expect(t.wheel(Math.max(1, 30 - i))).toBe(true);
      vi.advanceTimersByTime(16);
    }
    expect(t.begin).toHaveBeenCalledTimes(1);
    expect(t.ends).toHaveLength(1);
    // Only after a quiet moment can the next row be swiped.
    vi.advanceTimersByTime(QUIET_MS);
    t.wheel(5);
    expect(t.begin).toHaveBeenCalledTimes(2);
  });

  it("swipes right too, moves only towards sides that do something, and draws past 1.5 marks with resistance", () => {
    const t = tracker({ ...ROW, left: null });
    t.wheel(-10);
    expect(t.frames.at(-1)).toMatchObject({ offset: 10, side: "right", plan: { action: "toggleRead" } });
    // Back across the start: there is nothing on the left, so the row stops at its place.
    t.wheel(30);
    expect(t.frames.at(-1)).toMatchObject({ offset: 0, side: null, plan: null });
    t.wheel(-MARK * 2);
    const drawn = t.frames.at(-1)?.offset ?? 0;
    expect(drawn).toBeGreaterThan(MARK * 1.5);
    expect(drawn).toBeLessThan(MARK * 2);
  });

  it("turns into a vertical scroll by hand when a taken start goes on up or down before the row moved visibly", () => {
    const t = tracker();
    expect(t.wheel(3, 1)).toBe(true);
    expect(t.wheel(1, 8)).toBe(true);
    expect(t.ends).toEqual([expect.objectContaining({ commit: false })]);
    expect(t.scrolled).toEqual([8]);
    t.wheel(0, 12);
    expect(t.scrolled).toEqual([8, 12]);
    // Once the row moved beyond the slop, the axis stays.
    vi.advanceTimersByTime(QUIET_MS);
    const u = tracker();
    u.wheel(SLOP + 2, 0);
    u.wheel(0, 20);
    expect(u.scrolled).toEqual([]);
  });

  it("keeps a sideways gesture over something that does not swipe from the web view, and leaves a wide table's scrolling alone", () => {
    const none = tracker("none");
    expect(none.wheel(20, 0)).toBe(true);
    expect(none.wheel(20, 0)).toBe(true);
    expect(none.frames).toEqual([]);
    const scroll = tracker("scroll");
    expect(scroll.wheel(20, 0)).toBe(false);
    expect(scroll.wheel(20, 0)).toBe(false);
  });

  it("cancels a gesture without running anything", () => {
    const t = tracker();
    t.wheel(MARK + 10);
    t.swipe.cancel();
    expect(t.ends).toEqual([expect.objectContaining({ commit: false })]);
    vi.advanceTimersByTime(QUIET_MS);
    expect(t.ends).toHaveLength(1);
  });
});

// ---- In the list ----

const WRITABLE = makeAccount({ writesEnabled: true });
const READ_ONLY = makeAccount({ writesEnabled: false });

function setup({
  account = WRITABLE,
  items = makeMessages(6),
  swipeActions,
}: { account?: typeof WRITABLE; items?: MessageListItem[]; swipeActions?: SwipeActions } = {}) {
  const core = mockCore({
    accounts: [account],
    mailboxes: [...standardMailboxes(), makeMailbox({ id: 7, path: "Archive", role: "archive", roleSource: "server" })],
    messages: { 1: items },
    views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
    readingPreferences: { markReadOnOpen: "never" },
    // Stage 24: what the core holds for the swipe actions (its default unless given).
    ...(swipeActions && { ui: { preferences: { ...DEFAULT_UI_PREFERENCES, swipeActions } } }),
  });
  return { core, items, ...renderApp() };
}

const actionCalls = (core: ReturnType<typeof mockCore>) =>
  core.callsOf("apply_action") as { action: MailAction; messages: { mailboxId: number; messageId: number }[] }[];

async function rowOf(subject: string): Promise<HTMLElement> {
  const listbox = await screen.findByRole("listbox", { name: /^Messages in/ });
  const option = within(listbox)
    .getAllByRole("option")
    .find((o) => optionName(o).includes(`, ${subject},`));
  if (!option) throw new Error(`no row ${subject}`);
  return option;
}

/** A two-finger swipe as the web view reports it: wheel events on the row, then a quiet moment. */
function swipeOver(row: HTMLElement, deltaX: number, steps = 6): boolean[] {
  const kept: boolean[] = [];
  // The listener sits on the list; the events start at a part of the row, like the pointer's.
  const target = row.querySelector("[data-testid='row-subject']") ?? row;
  for (let i = 0; i < steps; i += 1) kept.push(!fireEvent.wheel(target, { deltaX: deltaX / steps, deltaY: 0 }));
  return kept;
}

/** jsdom has no layout: rows 800 px wide, so the mark is 128 px (`markOf`). */
const LIST_MARK = markOf(800);

describe("swiping list rows", () => {
  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
  });

  it("swiping left archives the row like its quick action, with undo; the reveal shows the action meanwhile", async () => {
    const { core, items, user } = setup();
    const row = await rowOf("Message 2");
    expect(swipeOver(row, 60, 3).every(Boolean)).toBe(true);
    const reveal = within(row).getByTestId("swipe-reveal");
    expect(reveal.dataset["swipeReveal"]).toBe("left");
    expect(within(reveal).getByTestId("swipe-reveal-label").textContent).toBe("Archive");
    expect(reveal.dataset["latched"]).toBeUndefined();
    swipeOver(row, LIST_MARK + 12 - 60, 1);
    expect(within(row).getByTestId("swipe-reveal").dataset["latched"]).toBe("true");
    // Its content follows through the CSSOM, the row clips it.
    expect(row.querySelector<HTMLElement>("[data-swipe-content]")?.style.transform).toMatch(new RegExp(`^translate3d\\(-${String(LIST_MARK + 12)}px, 0(px)?, 0(px)?\\)$`));
    expect(row.dataset["swiping"]).toBe("");

    await waitFor(() => {
      expect(actionCalls(core).map((call) => call.action)).toEqual([{ type: "archive" }]);
    });
    expect(actionCalls(core)[0]?.messages).toEqual([{ mailboxId: 1, messageId: items[1]?.id }]);
    const listbox = screen.getByRole("listbox", { name: /^Messages in/ });
    await waitFor(() => {
      expect(within(listbox).queryByText("Message 2")).toBeNull();
    });
    const notice = await screen.findByTestId("notice");
    expect(notice.textContent).toContain("Archived");
    await user.click(within(notice).getByRole("button", { name: /Undo/ }));
    await waitFor(() => {
      expect(core.callsOf("undo_action")).toHaveLength(1);
    });
    expect(await within(listbox).findByText("Message 2")).toBeTruthy();
  });

  it("swiping right marks read or unread and the row stays and springs back", async () => {
    const { core, items } = setup();
    const row = await rowOf("Message 1");
    swipeOver(row, -(LIST_MARK + 30));
    expect(within(row).getByTestId("swipe-reveal-label").textContent).toBe("Read");
    await waitFor(() => {
      expect(actionCalls(core).map((call) => call.action)).toEqual([{ type: "markRead" }]);
    });
    expect(actionCalls(core)[0]?.messages).toEqual([{ mailboxId: 1, messageId: items[0]?.id }]);
    await waitFor(() => {
      expect(within(row).queryByTestId("swipe-reveal")).toBeNull();
    });
    expect(row.isConnected).toBe(true);
    expect(row.querySelector<HTMLElement>("[data-swipe-content]")?.style.transform).toBe("");
    expect(row.dataset["swiping"]).toBeUndefined();
  });

  it("letting go before the mark runs nothing", async () => {
    const { core } = setup();
    const row = await rowOf("Message 3");
    swipeOver(row, 30);
    expect(within(row).getByTestId("swipe-reveal")).toBeTruthy();
    await waitFor(() => {
      expect(within(row).queryByTestId("swipe-reveal")).toBeNull();
    });
    expect(actionCalls(core)).toEqual([]);
  });

  it("a read-only account springs back and says why, like the hover bar", async () => {
    const { core } = setup({ account: READ_ONLY });
    const row = await rowOf("Message 2");
    swipeOver(row, LIST_MARK + 30);
    // The lock instead of the action's symbol, no colour.
    expect(within(row).getByTestId("swipe-reveal").className).toContain("bg-badge");
    const notice = await screen.findByTestId("notice");
    expect(notice.dataset["noticeKind"]).toBe("readOnly");
    expect(actionCalls(core)).toEqual([]);
    await waitFor(() => {
      expect(within(row).queryByTestId("swipe-reveal")).toBeNull();
    });
    expect(row.isConnected).toBe(true);
  });

  it("runs the actions chosen in the settings; a direction set to nothing does not move", async () => {
    const { core } = setup({ swipeActions: { left: "delete", right: "none" } });
    const row = await rowOf("Message 4");
    expect(useSwipeStore.getState().actions).toEqual({ left: "delete", right: "none" });
    // Right: nothing to do, the gesture is still kept from the web view.
    expect(swipeOver(row, -(LIST_MARK + 30)).every(Boolean)).toBe(true);
    expect(within(row).queryByTestId("swipe-reveal")).toBeNull();
    // It stays where it is (at most an offset of 0).
    expect(row.querySelector<HTMLElement>("[data-swipe-content]")?.style.transform ?? "").toMatch(/^(|translate3d\(0px, 0(px)?, 0(px)?\))$/);
    await new Promise((resolve) => setTimeout(resolve, QUIET_MS + 20));
    expect(actionCalls(core)).toEqual([]);
    swipeOver(row, LIST_MARK + 30);
    await waitFor(() => {
      expect(actionCalls(core).map((call) => call.action)).toEqual([{ type: "delete" }]);
    });
  });

  it("flags with the flag action", async () => {
    const { core } = setup({ swipeActions: { left: "toggleFlag", right: "toggleRead" } });
    const row = await rowOf("Message 5");
    swipeOver(row, LIST_MARK + 30);
    expect(within(row).getByTestId("swipe-reveal-label").textContent).toBe("Flag");
    await waitFor(() => {
      expect(actionCalls(core).map((call) => call.action)).toEqual([{ type: "flag" }]);
    });
  });

  it("never touches vertical scrolling: an up-and-down wheel over a row is not cancelled", async () => {
    setup();
    const row = await rowOf("Message 2");
    expect(fireEvent.wheel(row, { deltaX: 1, deltaY: 40 })).toBe(true);
    expect(fireEvent.wheel(row, { deltaX: 30, deltaY: 2 })).toBe(true);
    expect(within(row).queryByTestId("swipe-reveal")).toBeNull();
  });

  it("the setting saves both directions to the core", async () => {
    const { core, user } = setup();
    await rowOf("Message 1");
    await user.click(screen.getByRole("button", { name: "Settings" }));
    await user.click(await screen.findByRole("tab", { name: "Reading" }));
    const left = await screen.findByRole("radiogroup", { name: "Swipe left" });
    expect(within(left).getByRole("radio", { name: "Archive" }).getAttribute("aria-checked")).toBe("true");
    const right = screen.getByRole("radiogroup", { name: "Swipe right" });
    expect(within(right).getByRole("radio", { name: "Read or unread" }).getAttribute("aria-checked")).toBe("true");
    await user.click(within(right).getByRole("radio", { name: "Nothing" }));
    await waitFor(() => {
      expect(core.ui.preferences.swipeActions).toEqual({ left: "archive", right: "none" });
    });
  });
});

describe("motion of leaving rows", () => {
  const animations: { element: Element; keyframes: Keyframe[] }[] = [];

  beforeEach(() => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(800);
    // The tokens as tokens.css has them, and an engine with the Web Animations API.
    document.documentElement.style.setProperty("--ui-duration-base", "180ms");
    document.documentElement.style.setProperty("--ui-ease-out", "cubic-bezier(0.22, 1, 0.36, 1)");
    animations.length = 0;
    Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null) {
      animations.push({ element: this, keyframes: keyframes as Keyframe[] });
      return { finished: new Promise(() => undefined), cancel: () => undefined } as unknown as Animation;
    };
  });
  afterEach(() => {
    document.documentElement.style.removeProperty("--ui-duration-base");
    document.documentElement.style.removeProperty("--ui-ease-out");
    delete (Element.prototype as Partial<Element>).animate;
  });

  it("a swiped row's copy slides on and fades while the rows glide into the gap; the row itself is gone at once", async () => {
    const { core } = setup();
    const row = await rowOf("Message 2");
    swipeOver(row, LIST_MARK + 32);
    await waitFor(() => {
      expect(actionCalls(core)).toHaveLength(1);
    });
    const layer = screen.getByTestId("list-leaving");
    const copy = layer.firstElementChild as HTMLElement | null;
    expect(copy).not.toBeNull();
    // A copy for the eyes only: no option, no ids, no test ids, hidden and inert.
    expect(copy?.getAttribute("role")).toBeNull();
    expect(copy?.querySelector("[id]")).toBeNull();
    expect(copy?.querySelector("[data-testid]")).toBeNull();
    expect(layer.getAttribute("aria-hidden")).toBe("true");
    expect(copy?.inert).toBe(true);
    // From where the swipe left it to the row's end.
    const slide = animations.find((entry) => entry.element.parentElement === copy);
    expect(slide?.keyframes).toEqual([{ transform: `translate3d(-${String(LIST_MARK + 32)}px, 0, 0)` }, { transform: "translate3d(-800px, 0, 0)" }]);
    expect(animations.some((entry) => entry.element === copy)).toBe(true);
    const listbox = screen.getByRole("listbox", { name: /^Messages in/ });
    expect(listbox.dataset["listGlide"]).toBe("");
    // The option is gone at once (the copy is no option).
    await waitFor(() => {
      expect(within(listbox).getAllByRole("option").map(optionName).some((name) => name.includes(", Message 2,"))).toBe(false);
    });
  });

  it("a row archived from the keyboard slides out a short way", async () => {
    const { user } = setup();
    const row = await rowOf("Message 1");
    await user.click(row);
    await user.keyboard("e");
    const copy = screen.getByTestId("list-leaving").firstElementChild;
    expect(copy).not.toBeNull();
    const slide = animations.find((entry) => entry.element.parentElement === copy);
    expect(slide?.keyframes).toEqual([{ transform: "translate3d(0px, 0, 0)" }, { transform: "translate3d(-48px, 0, 0)" }]);
  });

  describe("the rows' glide ends on time", () => {
    /** What `endGlide` finished: the rows' transitions as the engine lists them (jsdom has none). */
    const finished: string[] = [];
    beforeEach(() => {
      // A long glide here: clicking and typing take more than 240 ms on a slow CI runner, and the
      // checks need the glide still running when they start.
      document.documentElement.style.setProperty("--ui-duration-base", "1500ms");
      finished.length = 0;
      // Each row with its glide (a transition of `transform`), a fade (Web Animations API) and a
      // colour transition, still running: a page the engine takes for hidden gets no frames.
      Element.prototype.getAnimations = function (this: Element) {
        const index = this.getAttribute("data-index");
        if (index === null) return [];
        const entry = (name: string, transitionProperty?: string) =>
          ({ ...(transitionProperty && { transitionProperty }), finish: () => finished.push(`${name} ${index}`) }) as unknown as Animation;
        return [entry("glide", "transform"), entry("fade"), entry("colour", "background-color")];
      };
    });
    afterEach(() => {
      delete (Element.prototype as Partial<Element>).getAnimations;
      document.documentElement.style.removeProperty("--ui-row-height");
      act(() => {
        useLayoutStore.getState().setLayout({ density: "comfortable" });
      });
    });

    async function archiveFirst() {
      const { user } = setup();
      await user.click(await rowOf("Message 1"));
      await user.keyboard("e");
      const listbox = screen.getByRole("listbox", { name: /^Messages in/ });
      expect(listbox.dataset["listGlide"]).toBe("");
      expect(finished).toEqual([]);
      return listbox;
    }

    it("after its time the rows still on their way are at their places, without frames too", async () => {
      const listbox = await archiveFirst();
      // base (1.5 s in this block) + 60 ms.
      await waitFor(
        () => {
          expect(listbox.dataset["listGlide"]).toBeUndefined();
        },
        { timeout: 4000 },
      );
      expect(finished.length).toBeGreaterThan(0);
      expect(finished.every((name) => name.startsWith("glide "))).toBe(true);
    });

    it("new row heights end it at once: the rows jump to their places as before", async () => {
      const listbox = await archiveFirst();
      // Compact rows (the token as tokens.css has it under `data-density="compact"`).
      document.documentElement.style.setProperty("--ui-row-height", "2.125rem");
      act(() => {
        useLayoutStore.getState().setLayout({ density: "compact" });
      });
      expect(listbox.dataset["listGlide"]).toBeUndefined();
      expect(finished.length).toBeGreaterThan(0);
      expect(finished.every((name) => name.startsWith("glide "))).toBe(true);
    });
  });

  it("a row snoozed in the inbox leaves at once and slides out; the next message takes the cursor", async () => {
    const { core, user, items } = setup();
    const row = await rowOf("Message 1");
    await user.click(row);
    await user.click(await toolbarAction(user, screen.getByRole("toolbar", { name: "Message actions" }), "Snooze"));
    const picker = await screen.findByTestId("snooze-picker");
    await user.click(within(picker).getByTestId("snooze-tomorrow"));
    expect(screen.getByTestId("list-leaving").childElementCount).toBe(1);
    const listbox = screen.getByRole("listbox", { name: /^Messages in/ });
    const options = () => within(listbox).getAllByRole("option").map(optionName);
    expect(options().some((name) => name.includes(", Message 1,"))).toBe(false);
    expect(within(listbox).getAllByRole("option").filter((o) => o.getAttribute("aria-selected") === "true").map(optionName)).toEqual([
      expect.stringContaining(", Message 2,"),
    ]);
    await waitFor(() => {
      expect(core.callsOf("snooze_messages")).toEqual([{ messageIds: [items[0]?.id], choice: { kind: "tomorrow" } }]);
    });
    // The reloaded inbox leaves it out too.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(options().some((name) => name.includes(", Message 1,"))).toBe(false);
  });

  it("nothing slides or glides under reduced motion", async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = (query: string) => ({ ...matchMedia(query), matches: query === "(prefers-reduced-motion: reduce)" });
    try {
      const { user } = setup();
      const row = await rowOf("Message 1");
      await user.click(row);
      await user.keyboard("e");
      await waitFor(() => {
        expect(within(screen.getByRole("listbox", { name: /^Messages in/ })).queryByText("Message 1")).toBeNull();
      });
      // Reduced motion here: the swipe springs back at once (no settling).
      expect(screen.getByTestId("list-leaving").childElementCount).toBe(0);
      expect(screen.getByRole("listbox", { name: /^Messages in/ }).dataset["listGlide"]).toBeUndefined();
      expect(animations).toEqual([]);
    } finally {
      window.matchMedia = matchMedia;
    }
  });
});
