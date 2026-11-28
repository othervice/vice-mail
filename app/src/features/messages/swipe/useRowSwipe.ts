import { useEffect, useEffectEvent, useState } from "react";
import { flushSync } from "react-dom";
import { motionMs } from "../../../components/motion";
import { createSwipeTracker, type SwipeFrame, type SwipeSide } from "./gesture";
import type { RowSwipePlan } from "./plan";

/** The row a swipe shows right now: what its reveal draws. */
export interface SwipeShown {
  key: string;
  side: SwipeSide;
  latched: boolean;
  plan: RowSwipePlan;
}

interface RowSwipeOptions {
  /** The list's scrolling element; null until it is mounted. */
  element: HTMLElement | null;
  /** What each direction does on the row with this key; null: the row does not swipe. */
  plansOf: (key: string) => Record<SwipeSide, RowSwipePlan | null> | null;
  /**
   * Runs a latched swipe on its row; true if the row left the list (its copy slides on from
   * `offset`), false if it stays (read or flag changed, a question opened, read-only).
   */
  commit: (key: string, plan: RowSwipePlan, side: SwipeSide, offset: number) => boolean;
}

/** The rows of the list that swipe carry this attribute with their key; their content `data-swipe-content`. */
export const SWIPE_ROW = "data-swipe-row";

interface Tracked {
  key: string;
  row: HTMLElement;
  content: HTMLElement;
  plans: Record<SwipeSide, RowSwipePlan | null>;
}

function sameShown(a: SwipeShown | null, b: SwipeShown | null): boolean {
  return a === b || (a !== null && b !== null && a.key === b.key && a.side === b.side && a.latched === b.latched && a.plan === b.plan);
}

/**
 * Stage 24 (decision 0090): two-finger swipes over the rows of a message list (`gesture.ts` has
 * the gesture's rules). A non-passive `wheel` listener on the list, so a sideways gesture can be
 * kept from the browser (no vertical drift, no back and forward of the web view); vertical
 * gestures are never cancelled. The row's content follows through the CSSOM (no render per
 * event); the reveal behind it renders when its side or latch changes. Letting go before the mark
 * springs the row back (in the `base` duration, none under "reduce motion"); past it the
 * action runs and the row either leaves (its copy slides on, `motion.ts`) or springs back with its
 * new state.
 */
export function useRowSwipe({ element, plansOf, commit }: RowSwipeOptions): SwipeShown | null {
  const [shown, setShown] = useState<SwipeShown | null>(null);
  const plansFor = useEffectEvent(plansOf);
  const commitSwipe = useEffectEvent(commit);

  useEffect(() => {
    if (!element) return undefined;
    let tracked: Tracked | null = null;
    let event: WheelEvent | null = null;
    const settling = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    const show = (next: SwipeShown | null) => {
      setShown((current) => (sameShown(current, next) ? current : next));
    };
    const shownOf = (current: Tracked, frame: SwipeFrame): SwipeShown | null => {
      const plan = frame.side === null ? null : current.plans[frame.side];
      return plan && frame.side ? { key: current.key, side: frame.side, latched: frame.latched, plan } : null;
    };
    const draw = (current: Tracked, frame: SwipeFrame) => {
      current.content.style.transform = `translate3d(${String(frame.offset)}px, 0, 0)`;
      current.row.style.setProperty("--swipe-progress", String(Math.min(1, frame.progress)));
      // How much of the reveal shows: its symbol and name take no more (SwipeReveal).
      current.row.style.setProperty("--swipe-offset", `${String(Math.abs(frame.offset))}px`);
    };
    const clear = (row: HTMLElement, content: HTMLElement) => {
      settling.delete(row);
      delete row.dataset["swiping"];
      delete row.dataset["swipeSettling"];
      row.style.removeProperty("--swipe-offset");
      content.style.removeProperty("transform");
      row.style.removeProperty("--swipe-progress");
      setShown((current) => (current && current.key === row.getAttribute(SWIPE_ROW) ? null : current));
    };
    /** The row slides back to its place (its new state shows meanwhile), then the reveal goes. */
    const springBack = (current: Tracked) => {
      const { row, content } = current;
      row.dataset["swipeSettling"] = "";
      content.style.transform = "translate3d(0px, 0, 0)";
      const duration = motionMs("base");
      if (duration === 0) {
        clear(row, content);
        return;
      }
      settling.set(
        row,
        setTimeout(() => {
          clear(row, content);
        }, duration),
      );
    };

    const tracker = createSwipeTracker({
      begin: () => {
        // A table wider than the list scrolls sideways as before.
        if (element.scrollWidth > element.clientWidth + 1) return "scroll";
        const target = event?.target;
        const row = target instanceof Element ? target.closest<HTMLElement>(`[${SWIPE_ROW}]`) : null;
        if (!row || !element.contains(row)) return "none";
        const key = row.getAttribute(SWIPE_ROW) ?? "";
        const plans = plansFor(key);
        const content = row.querySelector<HTMLElement>(":scope > [data-swipe-content]");
        if (!plans || (!plans.left && !plans.right) || !content) return "none";
        // A row still springing back from the last swipe is taken from where it is.
        const timer = settling.get(row);
        if (timer !== undefined) clearTimeout(timer);
        settling.delete(row);
        delete row.dataset["swipeSettling"];
        row.dataset["swiping"] = "";
        tracked = { key, row, content, plans };
        return { key, width: row.clientWidth, left: plans.left, right: plans.right };
      },
      move: (frame) => {
        const current = tracked;
        if (!current) return;
        if (!current.row.isConnected) {
          tracked = null;
          tracker.cancel();
          show(null);
          return;
        }
        draw(current, frame);
        show(shownOf(current, frame));
      },
      end: (frame, run) => {
        const current = tracked;
        tracked = null;
        if (!current) return;
        if (!current.row.isConnected) {
          show(null);
          return;
        }
        const plan = frame.side === null ? null : current.plans[frame.side];
        if (!run || !plan || frame.side === null) {
          springBack(current);
          return;
        }
        // The latched state is on screen before the action runs: a leaving row's copy shows it.
        draw(current, frame);
        flushSync(() => {
          show(shownOf(current, { ...frame, latched: true }));
        });
        const left = commitSwipe(current.key, plan, frame.side, frame.offset);
        if (left) clear(current.row, current.content);
        else springBack(current);
      },
      scroll: (deltaY) => {
        element.scrollTop += deltaY;
      },
    });

    const onWheel = (wheel: WheelEvent) => {
      event = wheel;
      const prevent = tracker.wheel({
        deltaX: wheel.deltaX,
        deltaY: wheel.deltaY,
        deltaMode: wheel.deltaMode,
        modified: wheel.shiftKey || wheel.ctrlKey || wheel.altKey || wheel.metaKey,
      });
      event = null;
      if (prevent && wheel.cancelable) wheel.preventDefault();
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", onWheel);
      tracker.cancel();
      for (const timer of settling.values()) clearTimeout(timer);
    };
  }, [element]);

  return shown;
}
