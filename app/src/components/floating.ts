import { useEffect, useEffectEvent, useLayoutEffect, type ReactNode, type ReactPortal, type RefObject } from "react";
import { createPortal } from "react-dom";

/**
 * Stage 29 (decision 0098): one placement for every menu and dropdown that belongs to a control
 * (the "…" menus, the composer's menus, the choice menus, the inbox's scope, suggestion lists,
 * small panels and notices under a button). The layer is rendered into `document.body` (above
 * every pane, never cut off by a column that clips or scrolls), positioned `fixed` through CSSOM
 * custom properties (the CSP allows no style attributes) and measured against the window, like
 * the context menus (`ContextMenu`, `placeMenu`): below its control, above it only where it does
 * not fit below and there is more room above, moved back in at the sides, as high as the room on
 * its side (a long menu scrolls inside), always completely inside the window.
 */

/** Room kept between a layer and the window's edges (px). */
export const FLOAT_MARGIN = 8;
/** Gap between the control and a menu (px); panels and notices take 8. */
export const FLOAT_GAP = 4;
/**
 * Below this much room on its better side (about three entries) a layer gives up being beside its
 * control and takes the window's height instead, over the control (only in very small windows).
 */
export const FLOAT_MIN_ROOM = 96;

/**
 * Classes of every floating layer: fixed at the place `useFloating` computes (before the first
 * paint; until then at the window's corner, where `autoFocus` inside it scrolls nothing), above
 * the panes.
 */
export const FLOATING_LAYER = "fixed top-[var(--float-y,0px)] left-[var(--float-x,0px)] z-50";

/** Renders a floating layer into `document.body`, over every pane (React events still bubble to its owner). */
export function inBody(layer: ReactNode): ReactPortal {
  return createPortal(layer, document.body);
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Size {
  width: number;
  height: number;
}

export interface Placement {
  x: number;
  y: number;
  /** Where it opened. */
  side: "below" | "above";
  /** Its height may not be more than this (the room on its side); it scrolls inside. */
  maxHeight: number;
  /** Its width may not be more than this (the window's width without the margins). */
  maxWidth: number;
}

interface PlaceOptions {
  /** Which edges line up: the control's left and the layer's (`start`), or their right edges. */
  align?: "start" | "end";
  gap?: number;
  margin?: number;
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(value, high));

/**
 * Where a layer of `size` goes at the control's box `anchor` in a window of `view` (all in
 * viewport pixels): below it where all of it fits, above it where it does not and there is more
 * room above, else below; as high as the room on that side; lined up with the control at the
 * start or the end and pushed back inside at the window's sides. A layer that has hardly any room
 * on either side (`FLOAT_MIN_ROOM`) takes the window's height over its control.
 */
export function placeFloating(anchor: Box, size: Size, view: Size, { align = "start", gap = FLOAT_GAP, margin = FLOAT_MARGIN }: PlaceOptions = {}): Placement {
  const below = view.height - margin - (anchor.bottom + gap);
  const above = anchor.top - gap - margin;
  const side = size.height <= below || above <= below ? "below" : "above";
  const whole = Math.max(0, view.height - 2 * margin);
  // Never more than the window has, also for a control partly outside it.
  const room = clamp(side === "below" ? below : above, 0, whole);
  const maxWidth = Math.max(0, view.width - 2 * margin);
  const width = Math.min(size.width, maxWidth);
  const x = clamp(align === "start" ? anchor.left : anchor.right - width, margin, Math.max(margin, view.width - margin - width));
  if (room < Math.min(size.height, FLOAT_MIN_ROOM)) {
    const height = Math.min(size.height, whole);
    return { x, y: clamp(anchor.bottom + gap, margin, Math.max(margin, view.height - margin - height)), side, maxHeight: whole, maxWidth };
  }
  const height = Math.min(size.height, room);
  const y = side === "below" ? anchor.bottom + gap : anchor.top - gap - height;
  // A control partly outside the window (a column rolled past it) still leaves the layer inside.
  return { x, y: clamp(y, margin, Math.max(margin, view.height - margin - height)), side, maxHeight: room, maxWidth };
}

/**
 * What can be seen around `element`: the window, cut down by every ancestor that clips its
 * content in an axis (a scrolling column, `overflow-x: clip`). A layer closes when its control
 * leaves this area (rolled out of sight).
 */
export function visibleBounds(element: Element): Box {
  const bounds: Box = { left: 0, top: 0, right: window.innerWidth, bottom: window.innerHeight };
  const root = document.documentElement;
  for (let node = element.parentElement; node && node !== document.body && node !== root; node = node.parentElement) {
    const style = window.getComputedStyle(node);
    const clipsX = style.overflowX !== "visible";
    const clipsY = style.overflowY !== "visible";
    if (!clipsX && !clipsY) continue;
    const rect = node.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) continue;
    if (clipsX) {
      bounds.left = Math.max(bounds.left, rect.left);
      bounds.right = Math.min(bounds.right, rect.right);
    }
    if (clipsY) {
      bounds.top = Math.max(bounds.top, rect.top);
      bounds.bottom = Math.min(bounds.bottom, rect.bottom);
    }
  }
  return bounds;
}

function outOfSight(element: Element): boolean {
  const box = element.getBoundingClientRect();
  if (box.width === 0 && box.height === 0) return !element.isConnected;
  const seen = visibleBounds(element);
  return box.bottom <= seen.top || box.top >= seen.bottom || box.right <= seen.left || box.left >= seen.right;
}

/** Every open layer and the control it belongs to. */
const owners = new WeakMap<Element, Element>();

/**
 * Whether `node` is inside `container`, counting an open floating layer as inside the element it
 * belongs to (also a layer of a layer). For the checks "a press or the focus outside": a menu of
 * the composer is part of the composer though it lies in `document.body`.
 */
export function containsAcrossLayers(container: Node | null | undefined, node: Node | null | undefined): boolean {
  if (!container) return false;
  let current: Node | null = node ?? null;
  while (current) {
    if (container.contains(current)) return true;
    const element: Element | null = current instanceof Element ? current : current.parentElement;
    const layer = element?.closest("[data-floating]");
    if (!layer) return false;
    current = owners.get(layer) ?? null;
  }
  return false;
}

const TABBABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]';

/** The elements Tab stops at inside `root`, in document order. */
function tabbables(root: Element): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(TABBABLE)].filter((element) => element.tabIndex >= 0 && element.closest("[hidden], [inert]") === null);
}

const px = (value: number) => `${String(Math.round(value))}px`;

export interface FloatingOptions {
  /** Shown: placed now, and again whenever it renders, changes size or the window changes. */
  open: boolean;
  /** The control it belongs to: placed at its box; a press inside it is not "outside". */
  anchor: RefObject<HTMLElement | null>;
  /** The layer itself (rendered into `document.body` with `FLOATING_LAYER`). */
  floating: RefObject<HTMLElement | null>;
  align?: "start" | "end";
  gap?: number;
  /**
   * As wide as the control (`anchor`) or as its content without its padding (`content`): the
   * layer gets `--float-width` for its width class.
   */
  width?: "anchor" | "content" | undefined;
  /** Custom properties the layer takes over from its control (it is no longer inside it). */
  inherit?: readonly string[] | undefined;
  /**
   * Called when the layer should close: a press outside the layer and its control (`outside`),
   * the control rolled out of sight (`hidden`). Without it the layer stays and follows its control.
   */
  onDismiss?: ((reason: "outside" | "hidden") => void) | undefined;
}

/**
 * Places an open floating layer at its control (`placeFloating`) before it is painted, and keeps
 * it there: again after every render, when its content changes size, when the window changes size
 * and when an area around its control scrolls (it follows the control, and closes through
 * `onDismiss` once the control is out of sight). A press outside the layer and its control calls
 * `onDismiss("outside")`. The Tab order stays as if the layer stood right after its control: Tab
 * from the control's last stop goes into a layer that has stops of its own, Tab from the layer's
 * last stop goes on after the control, Shift+Tab from its first back to the control. Menus (no
 * stops, their items are reached with the arrows) close on Tab themselves and give the focus back
 * to their button first, so the browser goes on from there.
 */
export function useFloating({ open, anchor, floating, align = "start", gap = FLOAT_GAP, width, inherit, onDismiss }: FloatingOptions): void {
  const place = useEffectEvent(() => {
    const layer = floating.current;
    const owner = anchor.current;
    if (!open || !layer || !owner) return;
    const style = window.getComputedStyle(owner);
    for (const name of inherit ?? []) {
      const value = style.getPropertyValue(name).trim();
      if (value) layer.style.setProperty(name, value);
    }
    const at = owner.getBoundingClientRect();
    const box: Box = { left: at.left, top: at.top, right: at.right, bottom: at.bottom };
    if (width === "content") {
      box.left += Number.parseFloat(style.paddingLeft) || 0;
      box.right -= Number.parseFloat(style.paddingRight) || 0;
    }
    if (width) layer.style.setProperty("--float-width", px(Math.max(0, box.right - box.left)));
    // Measured at the window's corner with its own limits only, then put in place.
    layer.style.removeProperty("max-height");
    layer.style.removeProperty("max-width");
    layer.style.setProperty("--float-x", "0px");
    layer.style.setProperty("--float-y", "0px");
    const size = layer.getBoundingClientRect();
    const rtl = style.direction === "rtl";
    const spot = placeFloating(box, { width: size.width, height: size.height }, { width: window.innerWidth, height: window.innerHeight }, {
      align: rtl ? (align === "start" ? "end" : "start") : align,
      gap,
    });
    layer.style.setProperty("--float-x", px(spot.x));
    layer.style.setProperty("--float-y", px(spot.y));
    if (size.height > spot.maxHeight) layer.style.setProperty("max-height", px(spot.maxHeight));
    if (size.width > spot.maxWidth) layer.style.setProperty("max-width", px(spot.maxWidth));
    layer.setAttribute("data-side", spot.side);
  });
  const dismiss = useEffectEvent((reason: "outside" | "hidden") => {
    onDismiss?.(reason);
  });
  const dismissible = useEffectEvent(() => onDismiss !== undefined);

  // After every render while open: new content, a new control.
  useLayoutEffect(() => {
    place();
  });

  useLayoutEffect(() => {
    const layer = floating.current;
    const owner = anchor.current;
    if (!open || !layer || !owner) return undefined;
    layer.setAttribute("data-floating", "");
    owners.set(layer, owner);
    return () => {
      owners.delete(layer);
    };
  }, [open, anchor, floating]);

  useEffect(() => {
    const layer = floating.current;
    const owner = anchor.current;
    if (!open || !layer || !owner) return undefined;
    let frame = 0;
    const later = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        place();
      });
    };
    const onScroll = (event: Event) => {
      const target = event.target;
      // Its own scrolling, or an area the control is not in.
      if (target instanceof Node && (layer.contains(target) || (target !== document && !target.contains(owner)))) return;
      if (dismissible() && outOfSight(owner)) dismiss("hidden");
      else place();
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (containsAcrossLayers(owner, target) || containsAcrossLayers(layer, target)) return;
      dismiss("outside");
    };
    const onLayerKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.defaultPrevented) return;
      const stops = tabbables(layer);
      if (stops.length === 0) return;
      const exit = tabbables(owner).at(-1) ?? owner;
      if (!event.shiftKey && document.activeElement === stops.at(-1)) {
        // The browser goes on from here, to what follows the control.
        exit.focus();
      } else if (event.shiftKey && document.activeElement === stops[0]) {
        event.preventDefault();
        exit.focus();
      }
    };
    const onAnchorKey = (event: KeyboardEvent) => {
      if (event.key !== "Tab" || event.shiftKey || event.defaultPrevented) return;
      const stops = tabbables(layer);
      if (stops.length === 0 || document.activeElement !== tabbables(owner).at(-1)) return;
      event.preventDefault();
      stops[0]?.focus();
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(later);
    observer?.observe(layer);
    window.addEventListener("resize", later);
    document.addEventListener("scroll", onScroll, true);
    document.addEventListener("pointerdown", onPointerDown, true);
    layer.addEventListener("keydown", onLayerKey);
    owner.addEventListener("keydown", onAnchorKey);
    return () => {
      window.cancelAnimationFrame(frame);
      observer?.disconnect();
      window.removeEventListener("resize", later);
      document.removeEventListener("scroll", onScroll, true);
      document.removeEventListener("pointerdown", onPointerDown, true);
      layer.removeEventListener("keydown", onLayerKey);
      owner.removeEventListener("keydown", onAnchorKey);
    };
  }, [open, anchor, floating]);
}
