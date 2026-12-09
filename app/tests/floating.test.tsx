import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { createPortal } from "react-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { containsAcrossLayers, FLOAT_GAP, FLOAT_MARGIN, FLOATING_LAYER, placeFloating, useFloating, type Box, type Size } from "../src/components/floating";
import { useComposerStore } from "../src/stores/composer";
import { useUiStore } from "../src/stores/ui";
import { makeDraft, makeIdentity } from "./support/compose";
import { menuEntries, menuEntry, openComposerMenu } from "./support/composerMenus";
import { makeAccount, makeMailbox, makeMessages, makeView, mockCore, standardMailboxes } from "./support/core";
import { renderApp } from "./support/render";

/*
 * Stage 29, item 2 (decision 0098): every menu and dropdown that belongs to a control lies over
 * everything (in `document.body`) and is placed against the window, like the context menus: below
 * its control, above it only where it does not fit below and there is more room above, as high as
 * the room on its side, pushed back in at the sides, always completely inside the window. It still
 * belongs to its control: a press inside it is not "outside" the composer or the column.
 */

const box = (left: number, top: number, width: number, height: number): Box => ({ left, top, right: left + width, bottom: top + height });
const VIEW: Size = { width: 1000, height: 700 };
const M = FLOAT_MARGIN;
const G = FLOAT_GAP;

/** Whether a placed layer of `size` lies completely inside `view`, margins kept. */
function inside(spot: ReturnType<typeof placeFloating>, size: Size, view: Size): boolean {
  const width = Math.min(size.width, spot.maxWidth);
  const height = Math.min(size.height, spot.maxHeight);
  return spot.x >= M && spot.y >= M && spot.x + width <= view.width - M && spot.y + height <= view.height - M;
}

describe("placeFloating", () => {
  it("opens below its control where all of it fits, lined up at the start", () => {
    const spot = placeFloating(box(100, 100, 32, 32), { width: 200, height: 300 }, VIEW);
    expect(spot).toEqual({ x: 100, y: 132 + G, side: "below", maxHeight: VIEW.height - M - (132 + G), maxWidth: VIEW.width - 2 * M });
  });

  it("flips above where it does not fit below and there is more room above", () => {
    const spot = placeFloating(box(100, 600, 32, 32), { width: 200, height: 300 }, VIEW);
    expect(spot.side).toBe("above");
    expect(spot.y).toBe(600 - G - 300);
    expect(spot.maxHeight).toBe(600 - G - M);
  });

  it("stays below in a flat header even with little room below, never above the window's top", () => {
    // A toolbar's button at the top: more room below, whatever the menu's height.
    const spot = placeFloating(box(300, 12, 28, 28), { width: 240, height: 344 }, VIEW);
    expect(spot.side).toBe("below");
    expect(spot.y).toBe(40 + G);
    expect(inside(spot, { width: 240, height: 344 }, VIEW)).toBe(true);
  });

  it("takes the larger side when neither has room for all of it, as high as that room (it scrolls)", () => {
    const tall = { width: 200, height: 900 };
    const below = placeFloating(box(100, 300, 32, 32), tall, VIEW);
    expect(below).toMatchObject({ side: "below", y: 332 + G, maxHeight: VIEW.height - M - (332 + G) });
    const above = placeFloating(box(100, 400, 32, 32), tall, VIEW);
    expect(above).toMatchObject({ side: "above", y: M, maxHeight: 400 - G - M });
    expect(inside(below, tall, VIEW) && inside(above, tall, VIEW)).toBe(true);
  });

  it("is pushed back in at the sides, at the start and at the end", () => {
    expect(placeFloating(box(900, 100, 32, 32), { width: 192, height: 100 }, VIEW).x).toBe(VIEW.width - M - 192);
    expect(placeFloating(box(40, 100, 32, 32), { width: 192, height: 100 }, VIEW, { align: "end" }).x).toBe(M);
    expect(placeFloating(box(500, 100, 32, 32), { width: 192, height: 100 }, VIEW, { align: "end" }).x).toBe(532 - 192);
  });

  it("fits a window smaller than the layer: never wider or higher than the window", () => {
    const view = { width: 300, height: 150 };
    const size = { width: 400, height: 300 };
    const spot = placeFloating(box(100, 60, 32, 30), size, view);
    expect(spot.maxWidth).toBe(300 - 2 * M);
    expect(spot.x).toBe(M);
    // No side has room for three entries: over its control, the window's height.
    expect(spot.maxHeight).toBe(150 - 2 * M);
    expect(spot.y).toBe(M);
    expect(inside(spot, size, view)).toBe(true);
  });

  it("stays inside for a control partly out of the window (a column rolled past it)", () => {
    const spot = placeFloating(box(100, 690, 32, 32), { width: 200, height: 300 }, VIEW);
    expect(spot.side).toBe("above");
    expect(inside(spot, { width: 200, height: 300 }, VIEW)).toBe(true);
  });

  it("is always inside the window, whatever the control, the layer and the window", () => {
    let seed = 7;
    const next = (max: number) => {
      seed = (seed * 48271) % 2147483647;
      return seed % max;
    };
    for (let i = 0; i < 2000; i += 1) {
      const view = { width: 200 + next(1800), height: 120 + next(1200) };
      const size = { width: 20 + next(700), height: 20 + next(1400) };
      const anchor = box(next(view.width), next(view.height), 8 + next(200), 8 + next(60));
      const spot = placeFloating(anchor, size, view, { align: next(2) === 0 ? "start" : "end" });
      expect(inside(spot, size, view), JSON.stringify({ view, size, anchor, spot })).toBe(true);
    }
  });
});

/** A control with a layer, the way the menus use the hook. */
function Probe({ open, onDismiss, stops = false }: { open: boolean; onDismiss?: (reason: "outside" | "hidden") => void; stops?: boolean }) {
  const anchor = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  useFloating({ open, anchor, floating: layer, onDismiss });
  return (
    <div data-testid="scroller" style={undefined}>
      <div ref={anchor} data-testid="anchor">
        <button type="button">Control</button>
      </div>
      <button type="button">After</button>
      {open &&
        createPortal(
          <div ref={layer} data-testid="layer" className={FLOATING_LAYER}>
            {stops ? (
              <>
                <button type="button">First</button>
                <button type="button">Last</button>
              </>
            ) : (
              <span>Entry</span>
            )}
          </div>,
          document.body,
        )}
    </div>
  );
}

describe("useFloating", () => {
  let anchorBox = box(100, 100, 32, 32);
  let layerSize: Size = { width: 200, height: 300 };

  beforeEach(() => {
    vi.spyOn(window, "innerWidth", "get").mockReturnValue(VIEW.width);
    vi.spyOn(window, "innerHeight", "get").mockReturnValue(VIEW.height);
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      const id = this.dataset["testid"];
      if (id === "anchor") return DOMRect.fromRect({ x: anchorBox.left, y: anchorBox.top, width: anchorBox.right - anchorBox.left, height: anchorBox.bottom - anchorBox.top });
      if (id === "layer") return DOMRect.fromRect({ x: 0, y: 0, ...layerSize });
      return DOMRect.fromRect({ x: 0, y: 0, width: VIEW.width, height: VIEW.height });
    });
  });

  afterEach(() => {
    anchorBox = box(100, 100, 32, 32);
    layerSize = { width: 200, height: 300 };
  });

  it("renders the layer in the body and places it below its control before it is painted", () => {
    render(<Probe open />);
    const layer = screen.getByTestId("layer");
    expect(layer.parentElement).toBe(document.body);
    expect(layer.className).toContain("fixed");
    expect(layer.style.getPropertyValue("--float-x")).toBe("100px");
    expect(layer.style.getPropertyValue("--float-y")).toBe(`${String(132 + G)}px`);
    expect(layer.dataset["side"]).toBe("below");
    expect(layer.style.getPropertyValue("max-height")).toBe("");
  });

  it("opens above near the window's bottom, and gives a long layer the room there is", () => {
    anchorBox = box(100, 600, 32, 32);
    const { unmount } = render(<Probe open />);
    expect(screen.getByTestId("layer").dataset["side"]).toBe("above");
    expect(screen.getByTestId("layer").style.getPropertyValue("--float-y")).toBe(`${String(600 - G - 300)}px`);
    unmount();
    anchorBox = box(100, 300, 32, 32);
    layerSize = { width: 200, height: 900 };
    render(<Probe open />);
    expect(screen.getByTestId("layer").style.getPropertyValue("max-height")).toBe(`${String(VIEW.height - M - (332 + G))}px`);
  });

  it("closes on a press outside it and its control, not on one inside either", () => {
    const onDismiss = vi.fn();
    render(<Probe open onDismiss={onDismiss} />);
    fireEvent.pointerDown(screen.getByText("Entry"));
    fireEvent.pointerDown(screen.getByText("Control"));
    expect(onDismiss).not.toHaveBeenCalled();
    fireEvent.pointerDown(screen.getByText("After"));
    expect(onDismiss).toHaveBeenCalledWith("outside");
  });

  it("follows its control when an area around it scrolls, and closes once the control is out of sight", () => {
    const onDismiss = vi.fn();
    render(<Probe open onDismiss={onDismiss} />);
    const layer = screen.getByTestId("layer");
    anchorBox = box(100, 200, 32, 32);
    fireEvent.scroll(screen.getByTestId("scroller"));
    expect(layer.style.getPropertyValue("--float-y")).toBe(`${String(232 + G)}px`);
    expect(onDismiss).not.toHaveBeenCalled();
    // Its own scrolling changes nothing.
    fireEvent.scroll(layer);
    anchorBox = box(100, 900, 32, 32);
    fireEvent.scroll(screen.getByTestId("scroller"));
    expect(onDismiss).toHaveBeenCalledWith("hidden");
  });

  it("keeps the Tab order as if the layer stood right after its control", async () => {
    const user = userEvent.setup();
    render(<Probe open stops />);
    screen.getByText("Control").focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByText("First"));
    await user.tab();
    expect(document.activeElement).toBe(screen.getByText("Last"));
    await user.tab();
    // Out of the layer: on after the control.
    expect(document.activeElement).toBe(screen.getByText("After"));
    screen.getByText("First").focus();
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(screen.getByText("Control"));
  });

  it("counts a layer as inside its control's container, also a layer of a layer", () => {
    function Nested() {
      const outerAnchor = useRef<HTMLDivElement>(null);
      const outerLayer = useRef<HTMLDivElement>(null);
      const innerAnchor = useRef<HTMLDivElement>(null);
      const innerLayer = useRef<HTMLDivElement>(null);
      useFloating({ open: true, anchor: outerAnchor, floating: outerLayer });
      useFloating({ open: true, anchor: innerAnchor, floating: innerLayer });
      return (
        <section data-testid="container">
          <div ref={outerAnchor} />
          {createPortal(
            <div ref={outerLayer} className={FLOATING_LAYER}>
              <div ref={innerAnchor} />
              {createPortal(
                <div ref={innerLayer} className={FLOATING_LAYER}>
                  <button type="button">Deep</button>
                </div>,
                document.body,
              )}
            </div>,
            document.body,
          )}
        </section>
      );
    }
    render(<Nested />);
    const container = screen.getByTestId("container");
    const deep = screen.getByText("Deep");
    expect(container.contains(deep)).toBe(false);
    expect(containsAcrossLayers(container, deep)).toBe(true);
    const stranger = document.createElement("div");
    document.body.append(stranger);
    expect(containsAcrossLayers(container, stranger)).toBe(false);
    stranger.remove();
  });
});

describe("menus of the composer, in the body", () => {
  const ADA = makeAccount({ writesEnabled: true, color: 2 });
  const GRACE = { name: "Grace Hopper", email: "grace@example.org" };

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

  async function openComposer() {
    const identities = {
      [ADA.id]: [
        makeIdentity({ id: 1, accountId: ADA.id, email: "ada@vicemail.test", name: "Ada Lovelace" }),
        makeIdentity({ id: 2, accountId: ADA.id, email: "ada@work.test", name: "Ada (work)", isDefault: false }),
      ],
    };
    const draft = makeDraft({ accountId: ADA.id, to: [GRACE], subject: "Menus" });
    const items = makeMessages(3);
    const core = mockCore({
      accounts: [ADA],
      mailboxes: standardMailboxes(),
      messages: { 1: items },
      views: Object.fromEntries(items.map((item) => [item.id, makeView(item)])),
      readingPreferences: { markReadOnOpen: "never" },
      compose: { drafts: [draft], identities },
    });
    const { user } = renderApp();
    await screen.findByRole("button", { name: "New message" });
    act(() => {
      useComposerStore.getState().open({ kind: "draft", draftId: draft.id, draft });
    });
    await screen.findByLabelText("Subject");
    return { core, user, card: screen.getByTestId("composer") };
  }

  it("a press and a click inside From keep the composer, pick the address, and the focus goes back", async () => {
    const { core, user, card } = await openComposer();
    await within(card).findByTestId("composer-identity");
    const menu = await openComposerMenu(user, "composer-identity");
    expect(menu.parentElement).toBe(document.body);
    expect(card.contains(menu)).toBe(false);
    expect(containsAcrossLayers(card, menu)).toBe(true);
    // user.click: pointerdown, mousedown, pointerup, mouseup, click on the entry in the body.
    await user.click(menuEntry(menu, "Ada (work) · ada@work.test"));
    expect(screen.getByTestId("composer")).toBe(card);
    expect(screen.queryByTestId("composer-identity-menu")).toBeNull();
    await waitFor(() => {
      expect(core.callsOf("save_draft").at(-1)?.["update"]).toMatchObject({ identityId: 2 });
    });
    expect(document.activeElement).toBe(within(card).getByTestId("composer-identity"));
  });

  it("keys inside a composer menu stay the composer's (the list's single keys do not act behind it)", async () => {
    const { user } = await openComposer();
    const menu = await openComposerMenu(user, "composer-options");
    expect(menuEntries(menu).length).toBeGreaterThan(0);
    const reached = vi.fn();
    window.addEventListener("keydown", reached);
    try {
      await user.keyboard("e");
      await user.keyboard("#");
    } finally {
      window.removeEventListener("keydown", reached);
    }
    expect(reached).not.toHaveBeenCalled();
    expect(screen.getByTestId("composer-options-menu")).toBeTruthy();
    // Escape closes the menu, not the composer.
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("composer-options-menu")).toBeNull();
    expect(screen.getByTestId("composer")).toBeTruthy();
  });

  it("the template list stays open for a press inside it and closes for one outside", async () => {
    const { user, card } = await openComposer();
    await user.click(within(card).getByTestId("composer-template"));
    const list = await screen.findByTestId("composer-template-menu");
    expect(list.parentElement).toBe(document.body);
    fireEvent.pointerDown(list);
    expect(screen.getByTestId("composer-template-menu")).toBeTruthy();
    fireEvent.pointerDown(within(card).getByLabelText("Subject"));
    await waitFor(() => {
      expect(screen.queryByTestId("composer-template-menu")).toBeNull();
    });
    expect(screen.getByTestId("composer")).toBe(card);
  });
});

describe("menus of the column lying over the content", () => {
  it("a press and the focus inside a row's menu keep the column open", async () => {
    const ada = makeAccount({ writesEnabled: true, displayName: "Ada" });
    mockCore({ accounts: [ada], mailboxes: standardMailboxes(ada.id), messages: { 1: [], 5: [], 6: [] } });
    const { user } = renderApp();
    await screen.findByRole("button", { name: "New message" });
    act(() => {
      useUiStore.setState({ sidebarNarrow: true, sidebarOverlay: true });
    });
    const column = await waitFor(() => {
      const found = document.querySelector<HTMLElement>('[data-testid="sidebar-column"][data-overlay]');
      expect(found).not.toBeNull();
      return found as HTMLElement;
    });
    await user.click(await within(column).findByRole("button", { name: "Options for Projekte" }));
    const menu = await screen.findByRole("menu", { name: "Options for Projekte" });
    expect(column.contains(menu)).toBe(false);
    const [first] = within(menu).getAllByRole("menuitem");
    fireEvent.pointerDown(first as HTMLElement);
    (first as HTMLElement).focus();
    expect(document.querySelector('[data-testid="sidebar-column"][data-overlay]')).toBe(column);
    expect(screen.getByRole("menu", { name: "Options for Projekte" })).toBe(menu);
    // A press outside both closes the menu and the column.
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(screen.queryByRole("menu", { name: "Options for Projekte" })).toBeNull();
    });
  });
});

describe("the inbox's scope in the head of the window", () => {
  it("lists the accounts over everything, on the current one, and closes on Escape or a press outside", async () => {
    vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
    const ada = makeAccount();
    const work = makeAccount({ id: "33333333-3333-4333-8333-333333333333", email: "work@example.com", displayName: "Work", color: 3 });
    mockCore({
      accounts: [ada, work],
      mailboxes: [...standardMailboxes(), makeMailbox({ id: 20, accountId: work.id, path: "INBOX", role: "inbox", roleSource: "server" })],
      messages: { 1: makeMessages(2), 20: [] },
    });
    const { user } = renderApp();
    const button = await screen.findByRole("button", { name: /^Show the inbox of/ });
    await user.click(button);
    const choices = await screen.findByRole("list", { name: "Show the inbox of" });
    // In the body: the toolbar's segment that clips it no longer cuts it off or rolls with it.
    expect(choices.parentElement).toBe(document.body);
    expect(choices.className).toContain("fixed");
    await waitFor(() => {
      expect(document.activeElement?.getAttribute("aria-current")).toBe("true");
    });
    expect(choices.contains(document.activeElement)).toBe(true);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("list", { name: "Show the inbox of" })).toBeNull();
    expect(document.activeElement).toBe(button);
    await user.click(button);
    await screen.findByRole("list", { name: "Show the inbox of" });
    fireEvent.pointerDown(document.body);
    await waitFor(() => {
      expect(screen.queryByRole("list", { name: "Show the inbox of" })).toBeNull();
    });
  });
});
