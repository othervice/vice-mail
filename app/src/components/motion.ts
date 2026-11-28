/**
 * Stage 24 (decision 0091): the app's motion in one place. Three durations and one curve, the
 * tokens of `styles/tokens.css` (`--ui-duration-fast`, `-base`, `-slow`: 120, 180, 240 ms;
 * `--ui-ease-out`); CSS transitions use the same tokens. "Reduce motion" of the system sets the
 * durations to 0 there, and so here: every animation started through this module falls away
 * with them, and so does every one where no stylesheet is loaded (the unit tests).
 *
 * Motion never holds anything up: what an animation shows has already happened in the DOM, the
 * moving parts take no pointer events, and nothing waits for an animation to finish.
 */
export type MotionSpeed = "fast" | "base" | "slow";

const REDUCE = "(prefers-reduced-motion: reduce)";

/** Whether the system asks for less motion right now. */
export function reducedMotion(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(REDUCE).matches;
}

function token(name: string): string {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Milliseconds of a duration token now: 0 under "reduce motion" and without a stylesheet. */
export function motionMs(speed: MotionSpeed): number {
  if (reducedMotion()) return 0;
  const raw = token(`--ui-duration-${speed}`);
  const value = Number.parseFloat(raw);
  if (!Number.isFinite(value) || value <= 0) return 0;
  return raw.endsWith("ms") ? value : raw.endsWith("s") ? value * 1000 : 0;
}

/** The soft curve of the tokens (`--ui-ease-out`), as the Web Animations API takes it (no `var()` there). */
export function motionEase(): string {
  return token("--ui-ease-out") || "linear";
}

/**
 * Runs `keyframes` on `element` for one of the durations, with the app's curve. Null when there
 * is nothing to animate (reduced motion, no stylesheet, an engine without the API): the element
 * then simply shows its final state, which the DOM already has.
 */
export function animate(
  element: Element,
  keyframes: Keyframe[],
  speed: MotionSpeed,
  options: { easing?: string; delay?: number; fill?: FillMode } = {},
): Animation | null {
  const duration = motionMs(speed);
  if (duration === 0 || typeof element.animate !== "function") return null;
  const delay = options.delay ?? 0;
  const animation = element.animate(keyframes, {
    duration,
    easing: options.easing ?? motionEase(),
    delay,
    fill: options.fill ?? "none",
  });
  // A page the engine takes for hidden (a covered window, a locked screen) gets no frames: its
  // animations would wait on their first keyframe until it shows. They end on time regardless.
  window.setTimeout(
    () => {
      if (animation.playState === "running" || animation.playState === "paused") animation.finish();
    },
    Math.max(0, duration + delay) + 100,
  );
  return animation;
}

/**
 * Removes `element` once `animation` has run (or at once without one). A timer as well, in case
 * the animation never finishes (the element left the document, the engine dropped it).
 */
export function removeAfter(element: Element, animation: Animation | null, speed: MotionSpeed): void {
  if (!animation) {
    element.remove();
    return;
  }
  const remove = () => {
    element.remove();
  };
  animation.finished.then(remove, remove);
  window.setTimeout(remove, motionMs(speed) + 200);
}

/** Attributes a copy for motion must not keep: it is no control, no target, found by no test. */
const SCRUBBED = [
  "id",
  "role",
  "tabindex",
  "aria-selected",
  "aria-describedby",
  "aria-labelledby",
  "aria-controls",
  "aria-setsize",
  "aria-posinset",
  "aria-level",
  "aria-expanded",
  "aria-busy",
  "data-index",
  "data-testid",
  "draggable",
];

function scrub(element: Element): void {
  for (const name of SCRUBBED) element.removeAttribute(name);
  for (const child of element.children) scrub(child);
}

/**
 * A copy of `element` for motion only, appended to `parent`: something that just left the DOM
 * (or changed its shape) can still be seen leaving. Hidden from screen readers, inert, without
 * ids, roles or test ids; its inline style comes from the original through the CSSOM (the CSP
 * allows no style attributes), whatever an engine makes of a cloned one. Null under "reduce
 * motion", where nothing is seen leaving.
 */
export function motionCopy(element: HTMLElement, parent: Element): HTMLElement | null {
  if (motionMs("base") === 0) return null;
  const copy = element.cloneNode(true) as HTMLElement;
  scrub(copy);
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  copy.removeAttribute("style");
  for (const name of Array.from(element.style)) copy.style.setProperty(name, element.style.getPropertyValue(name));
  copy.style.pointerEvents = "none";
  parent.append(copy);
  return copy;
}
