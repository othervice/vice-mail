import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { motionMs, resetMotionForTests } from "../src/components/motion";
import { useCountMotion } from "../src/components/useCountMotion";
import { useComposerStore } from "../src/stores/composer";
import { makeDraft } from "./support/compose";
import { makeAccount, makeMailbox, makeMessages, makeView, mockCore, standardMailboxes } from "./support/core";
import { renderApp } from "./support/render";
import { DEFAULT_UI_PREFERENCES } from "./support/uiPrefs";

/*
 * Stage 24, item 5 (decision 0091): smooth motion besides the list (tests/swipe.test.tsx has the
 * list's): the sidebar's parts open and close, the composer card comes, goes and minimises,
 * counters change; all of it from the duration tokens, none of it under "reduce motion", none of
 * it delaying what it shows (the DOM is final at once).
 */

const ADA = makeAccount({ writesEnabled: true });
const animations: { element: Element; keyframes: Keyframe[] }[] = [];
let reduce = false;

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  // The tokens as tokens.css has them, and an engine with the Web Animations API.
  document.documentElement.style.setProperty("--ui-duration-fast", "120ms");
  document.documentElement.style.setProperty("--ui-duration-base", "180ms");
  document.documentElement.style.setProperty("--ui-duration-slow", "240ms");
  document.documentElement.style.setProperty("--ui-ease-out", "cubic-bezier(0.22, 1, 0.36, 1)");
  animations.length = 0;
  reduce = false;
  // The system's fake (tests/support/system.ts), with "reduce motion" as the test sets it.
  const system = window.matchMedia;
  window.matchMedia = (query: string) => ({ ...system(query), matches: reduce && query === "(prefers-reduced-motion: reduce)" });
  Element.prototype.animate = function (this: Element, keyframes: Keyframe[] | PropertyIndexedKeyframes | null) {
    animations.push({ element: this, keyframes: keyframes as Keyframe[] });
    return { finished: new Promise(() => undefined), cancel: () => undefined } as unknown as Animation;
  };
});

afterEach(() => {
  for (const name of ["--ui-duration-fast", "--ui-duration-base", "--ui-duration-slow", "--ui-ease-out"]) {
    document.documentElement.style.removeProperty(name);
  }
  delete (Element.prototype as Partial<Element>).animate;
});

/** Runs the frame the FLIP of the sidebar waits for. */
async function nextFrame() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(undefined)));
  });
}

describe("the durations", () => {
  it("are the tokens, and 0 under reduced motion or without a stylesheet", () => {
    expect([motionMs("fast"), motionMs("base"), motionMs("slow")]).toEqual([120, 180, 240]);
    reduce = true;
    expect(motionMs("base")).toBe(0);
    reduce = false;
    // Read once and kept while the app runs; without a style sheet nothing is kept.
    document.documentElement.style.removeProperty("--ui-duration-base");
    expect(motionMs("base")).toBe(180);
    resetMotionForTests();
    expect(motionMs("base")).toBe(0);
  });
});

describe("the sidebar", () => {
  // "All accounts" is there with more than one account.
  const WORK = makeAccount({ id: "33333333-3333-4333-8333-333333333333", email: "work@example.com", displayName: "Work", color: 3 });

  function setup() {
    const items = makeMessages(2);
    mockCore({
      accounts: [ADA, WORK],
      mailboxes: [...standardMailboxes(), makeMailbox({ id: 20, accountId: WORK.id, path: "INBOX", role: "inbox", roleSource: "server" })],
      messages: { 1: items },
      views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
      // The core's default: "More" closed; the column docked.
      ui: {
        preferences: DEFAULT_UI_PREFERENCES,
        layout: { readingPane: "right", density: "comfortable", sidebarExpanded: true, sidebarWidth: 240, listWidth: 384, listHeight: 320, contactPanel: true },
      },
    });
    return renderApp();
  }

  it("opening a part fades in what appears; the tree is complete at once", async () => {
    setup();
    const all = await screen.findByRole("tree", { name: "All accounts" });
    const before = within(all).getAllByRole("treeitem").length;
    fireEvent.click(within(all).getByTestId("sidebar-more"));
    // The entries are there right away, for the keyboard and screen readers.
    const opened = within(all).getAllByRole("treeitem");
    expect(opened.length).toBeGreaterThan(before);
    expect(animations).toEqual([]);
    await nextFrame();
    const faded = animations.filter((entry) => opened.includes(entry.element as HTMLElement));
    expect(faded).toHaveLength(opened.length - before);
    expect(faded[0]?.keyframes).toEqual([{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }]);
  });

  it("nothing moves under reduced motion", async () => {
    setup();
    reduce = true;
    const all = await screen.findByRole("tree", { name: "All accounts" });
    fireEvent.click(within(all).getByTestId("sidebar-more"));
    await nextFrame();
    expect(animations).toEqual([]);
  });
});

describe("the composer card", () => {
  beforeEach(() => {
    useComposerStore.setState({ session: null, openDraftId: null, sends: [], problems: [] });
    // ProseMirror measures the selection; jsdom has no layout.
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

  it("glides in, minimises to its bar and back, and glides out as a copy that is no dialog", async () => {
    const draft = makeDraft({ accountId: ADA.id, subject: "Moving" });
    const items = makeMessages(2);
    mockCore({
      accounts: [ADA],
      mailboxes: standardMailboxes(),
      messages: { 1: items },
      views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
      compose: { drafts: [draft] },
    });
    const { user } = renderApp();
    await screen.findByRole("button", { name: "New message" });
    act(() => {
      useComposerStore.getState().open({ kind: "draft", draftId: draft.id, draft });
    });
    const card = await screen.findByRole("dialog", { name: "Moving" });
    // In: from a little lower and smaller.
    expect(animations.find((entry) => entry.element === card)?.keyframes).toEqual([
      { opacity: 0, transform: "translateY(16px) scale(0.98)" },
      { opacity: 1, transform: "none" },
    ]);
    animations.length = 0;

    await user.click(within(card).getByTestId("composer-minimise"));
    // The card is the bar at once; a copy of the card shrinks towards it, the bar slides up.
    expect(card.dataset["minimised"]).toBe("true");
    const copies = [...(card.parentElement?.children ?? [])].filter((element) => element !== card && element.getAttribute("aria-hidden") === "true" && element.tagName === "SECTION");
    expect(copies).toHaveLength(1);
    expect(copies[0]?.getAttribute("role")).toBeNull();
    expect(copies[0]?.querySelector("[data-testid], [id]")).toBeNull();
    expect(animations.find((entry) => entry.element === card)?.keyframes).toEqual([{ transform: "translateY(100%)" }, { transform: "none" }]);
    expect(screen.getAllByTestId("composer")).toEqual([card]);
    animations.length = 0;

    await user.click(within(card).getByTestId("composer-restore"));
    expect(animations.find((entry) => entry.element === card)?.keyframes).toEqual([
      { opacity: 0, transform: "translateY(24px) scale(0.92)" },
      { opacity: 1, transform: "none" },
    ]);
    animations.length = 0;

    await user.click(within(card).getByTestId("composer-close"));
    await waitFor(() => {
      expect(screen.queryByTestId("composer")).toBeNull();
    });
    // Out: a copy (no dialog, nothing to find) sinks and fades.
    expect(screen.queryByRole("dialog")).toBeNull();
    const out = animations.find((entry) => entry.element.tagName === "SECTION");
    expect(out?.keyframes).toEqual([
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: "translateY(12px) scale(0.98)" },
    ]);
    expect(out?.element.getAttribute("aria-hidden")).toBe("true");
  });
});

describe("counters", () => {
  function Counter({ value }: { value: number }) {
    const ref = useCountMotion<HTMLSpanElement>(value);
    return <span ref={ref}>{value}</span>;
  }

  it("a changed number fades in from a nudge; not when it first shows, not under reduced motion", () => {
    const { rerender, container } = render(<Counter value={3} />);
    expect(animations).toEqual([]);
    rerender(<Counter value={4} />);
    expect(animations).toEqual([{ element: container.firstElementChild, keyframes: [{ opacity: 0.2, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }] }]);
    rerender(<Counter value={4} />);
    expect(animations).toHaveLength(1);
    reduce = true;
    rerender(<Counter value={5} />);
    expect(animations).toHaveLength(1);
  });
});
