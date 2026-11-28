import type { SwipeAction } from "../../../services/ipc";

/**
 * Stage 24 (decision 0090): two-finger swipes over a list row, read from `wheel` events. Neither
 * WebKit (macOS) nor WebView2 (Windows) tells a page when the fingers touch or leave the
 * trackpad, nor which events are the momentum after they left: the tracker only sees deltas and
 * the pauses between them. This module is the gesture's logic without the DOM, so it can be
 * tested on its own; `useRowSwipe` feeds it the events and draws what it says.
 *
 * - A gesture starts with the first event after a quiet moment and ends with the next quiet
 *   moment (`QUIET_MS` without an event): the fingers rest or lifted, and the momentum, if any,
 *   has run out.
 * - The axis is decided by that first event and kept: only a clearly sideways start (`AXIS`)
 *   swipes, anything else is left to the browser, which scrolls as always. A start that was taken
 *   for sideways but goes on mainly up or down before the row moved visibly scrolls the list by
 *   hand from then on (the engines let a page cancel the rest of a gesture only if it cancelled
 *   its first event).
 * - The row follows the deltas (as content follows horizontal scrolling: with natural scrolling
 *   the fingers), past `follow`'s soft limit with resistance. From the mark on (`markOf`) the
 *   action is latched; let go there and it runs, let go before and the row springs back. A long
 *   swipe (`FULL` marks) runs it at once, without waiting for the momentum to run out.
 * - After a release everything until the next quiet moment is swallowed: the momentum tail can
 *   never swipe the row that moved up under the pointer (no double actions).
 */

/** The way the row moves: "left" shows what lies behind its right end, "right" behind its left. */
export type SwipeSide = "left" | "right";

/** What one direction does on a row. */
export interface SwipePlan {
  action: Exclude<SwipeAction, "none">;
  /** The row's account is read-only: it moves and latches, but letting go only explains why not. */
  readOnly: boolean;
}

/** The row a gesture started on, with what each direction does there (null: it does not move that way). */
export interface SwipeRow {
  key: string;
  /** The row's width in CSS pixels (the mark depends on it). */
  width: number;
  left: SwipePlan | null;
  right: SwipePlan | null;
}

/** One `wheel` event, as far as the tracker needs it. */
export interface WheelInput {
  deltaX: number;
  deltaY: number;
  /** `WheelEvent.deltaMode`: only pixel deltas (trackpads) swipe. */
  deltaMode: number;
  /** Shift, Ctrl, Alt or Meta held: Shift+wheel scrolls sideways, Ctrl+wheel zooms. */
  modified: boolean;
}

/** What the row shows at one step of a gesture. */
export interface SwipeFrame {
  key: string;
  /** How far the content is moved, in CSS pixels (negative: to the left). */
  offset: number;
  side: SwipeSide | null;
  /** Past the mark: letting go runs the action. */
  latched: boolean;
  plan: SwipePlan | null;
  /** The gesture's distance relative to the mark (1 at the mark), for the reveal's fade. */
  progress: number;
}

/** What starts where the gesture began. */
export type SwipeStart =
  /** A row that swipes. */
  | SwipeRow
  /** Nothing swipes here (a heading, a bundle, a row where neither direction does anything): the gesture is taken so nothing else acts on it. */
  | "none"
  /** The list scrolls sideways (a wide table): the browser scrolls, nothing swipes. */
  | "scroll";

export interface SwipeHandlers {
  /** At a sideways gesture's start: what lies under the pointer. */
  begin: () => SwipeStart;
  /** Every step of a tracked gesture. */
  move: (frame: SwipeFrame) => void;
  /** The gesture ended on its row: `commit` past the mark, else the row springs back. */
  end: (frame: SwipeFrame, commit: boolean) => void;
  /** A gesture taken for sideways went on vertically: scroll the list by this much. */
  scroll: (deltaY: number) => void;
}

/** Milliseconds without an event that end a gesture (and its momentum). */
export const QUIET_MS = 140;
/** A first event is sideways if its horizontal part is this many times its vertical one. */
export const AXIS = 1.5;
/** Below this distance a taken gesture may still turn out vertical. */
export const SLOP = 10;
/** A swipe this many marks long runs at once. */
export const FULL = 2.5;
/** Below this share of the mark a latched swipe lets go of the latch again (no flicker at the mark). */
const UNLATCH = 0.85;

/** The mark: a quarter of the row, at least 64 and at most 128 CSS pixels. */
export function markOf(width: number): number {
  return Math.min(128, Math.max(64, width * 0.25));
}

/** Where the content is drawn for a gesture of `raw` pixels: 1:1 up to 1.5 marks, then with resistance. */
export function follow(raw: number, width: number): number {
  const mark = markOf(width);
  const soft = mark * 1.5;
  const distance = Math.abs(raw);
  const drawn = distance <= soft ? distance : soft + (distance - soft) * 0.35;
  return Math.sign(raw) * Math.min(drawn, width * 0.75);
}

type State =
  | { kind: "idle" }
  /** Not ours until the next quiet moment; `prevent`: still keep it from the browser. */
  | { kind: "ignore"; prevent: boolean }
  /** Taken for sideways, turned out vertical: scrolled by hand until the next quiet moment. */
  | { kind: "manual" }
  | { kind: "track"; row: SwipeRow; raw: number; latched: boolean; dx: number; dy: number }
  /** Released or run: the rest (the momentum) is swallowed until the next quiet moment. */
  | { kind: "done" };

export interface SwipeTracker {
  /** One event; true: the caller cancels it (`preventDefault`). */
  wheel: (input: WheelInput) => boolean;
  /** Ends a tracked gesture without running anything (its row went away, the list unmounts). */
  cancel: () => void;
}

export function createSwipeTracker(handlers: SwipeHandlers, quietMs: number = QUIET_MS): SwipeTracker {
  let state: State = { kind: "idle" };
  let timer: ReturnType<typeof setTimeout> | null = null;

  const frameOf = (track: Extract<State, { kind: "track" }>): SwipeFrame => {
    const side: SwipeSide | null = track.raw < 0 ? "left" : track.raw > 0 ? "right" : null;
    return {
      key: track.row.key,
      offset: follow(track.raw, track.row.width),
      side,
      latched: track.latched,
      plan: side === null ? null : track.row[side],
      progress: Math.abs(track.raw) / markOf(track.row.width),
    };
  };

  const quiet = () => {
    timer = null;
    const current = state;
    state = { kind: "idle" };
    if (current.kind === "track") handlers.end(frameOf(current), current.latched && current.raw !== 0);
  };

  const step = (track: Extract<State, { kind: "track" }>, input: WheelInput): boolean => {
    track.dx += Math.abs(input.deltaX);
    track.dy += Math.abs(input.deltaY);
    if (Math.abs(track.raw) < SLOP && track.dy > track.dx) {
      // Up or down after all: the row goes back, the list scrolls.
      state = { kind: "manual" };
      handlers.end({ ...frameOf(track), latched: false }, false);
      handlers.scroll(input.deltaY);
      return true;
    }
    // Content follows horizontal scrolling: a positive delta moves it to the left.
    let raw = track.raw - input.deltaX;
    if ((raw < 0 && !track.row.left) || (raw > 0 && !track.row.right)) raw = 0;
    track.raw = raw;
    const mark = markOf(track.row.width);
    const distance = Math.abs(raw);
    track.latched = track.latched ? distance >= mark * UNLATCH : distance >= mark;
    if (distance >= mark * FULL) {
      state = { kind: "done" };
      handlers.end(frameOf({ ...track, latched: true }), true);
      return true;
    }
    handlers.move(frameOf(track));
    return true;
  };

  return {
    wheel: (input) => {
      if (timer !== null) clearTimeout(timer);
      timer = setTimeout(quiet, quietMs);
      switch (state.kind) {
        case "ignore":
          return state.prevent;
        case "done":
          return true;
        case "manual":
          handlers.scroll(input.deltaY);
          return true;
        case "track":
          return step(state, input);
        case "idle":
          break;
      }
      const { deltaX, deltaY } = input;
      if (deltaX === 0 && deltaY === 0) {
        // Nothing to decide on yet; the next event starts the gesture.
        if (timer !== null) clearTimeout(timer);
        timer = null;
        return false;
      }
      if (input.modified || input.deltaMode !== 0 || Math.abs(deltaX) <= Math.abs(deltaY) * AXIS) {
        state = { kind: "ignore", prevent: false };
        return false;
      }
      const start = handlers.begin();
      if (start === "scroll") {
        state = { kind: "ignore", prevent: false };
        return false;
      }
      if (start === "none") {
        // Sideways over something that does not swipe: taken anyway, so the web view never
        // treats it as a gesture of its own (back and forward).
        state = { kind: "ignore", prevent: true };
        return true;
      }
      const track: Extract<State, { kind: "track" }> = { kind: "track", row: start, raw: 0, latched: false, dx: 0, dy: 0 };
      state = track;
      return step(track, input);
    },
    cancel: () => {
      if (timer !== null) clearTimeout(timer);
      timer = null;
      const current = state;
      state = { kind: "idle" };
      if (current.kind === "track") handlers.end({ ...frameOf(current), latched: false }, false);
    },
  };
}
