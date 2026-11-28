import { animate, motionCopy, motionMs, removeAfter } from "../../components/motion";

/**
 * Stage 24 (decision 0091): the composer card (decision 0086) glides in when it opens and when it
 * comes back from its bar, and out when it closes or is minimised; the bar slides up from the
 * window's edge. Only the floating card of the main window (`role="dialog"`); a composer in a
 * window of its own fills the window and does not move. The DOM changes at once as before (focus,
 * Tab, Escape work from the first frame); what leaves is a copy (`motionCopy`). Nothing under
 * "reduce motion".
 */

/** The floating card in this document, if one is open. */
export function composerCard(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-testid='composer'][role='dialog']");
}

/** The card appears: from a little lower and smaller, out of the bottom edge it docks to. */
export function cardEnters(card: HTMLElement, from: "open" | "bar", delay = 0): void {
  card.style.transformOrigin = from === "bar" ? "100% 100%" : "50% 100%";
  animate(
    card,
    [
      { opacity: 0, transform: from === "bar" ? "translateY(24px) scale(0.92)" : "translateY(16px) scale(0.98)" },
      { opacity: 1, transform: "none" },
    ],
    "slow",
    { delay },
  );
}

/** When the card of the composer `seq` began to glide in. */
let entrance: { seq: number; at: number } | null = null;

/**
 * A card of the composer `seq` mounted: the first one glides in; one that takes its place while
 * that runs (the loaded form after "Loading…") goes on from the same point, so the card glides
 * once whatever the loading does.
 */
export function cardMounted(card: HTMLElement, seq: number): void {
  const now = performance.now();
  if (entrance?.seq !== seq) entrance = { seq, at: now };
  const elapsed = now - entrance.at;
  if (elapsed < motionMs("slow")) cardEnters(card, "open", -elapsed);
}

/** The minimised bar slides up from the window's edge. */
export function barEnters(bar: HTMLElement): void {
  animate(bar, [{ transform: "translateY(100%)" }, { transform: "none" }], "base");
}

/**
 * The card as it is now leaves: closing, it sinks a little and fades; minimised, it shrinks
 * towards the bar at the bottom right.
 */
export function cardLeaves(card: HTMLElement, to: "close" | "bar"): void {
  const parent = card.parentElement;
  if (!parent) return;
  const copy = motionCopy(card, parent);
  if (!copy) return;
  copy.style.transformOrigin = to === "bar" ? "100% 100%" : "50% 100%";
  const fade = animate(
    copy,
    [
      { opacity: 1, transform: "none" },
      { opacity: 0, transform: to === "bar" ? "translateY(24px) scale(0.92)" : "translateY(12px) scale(0.98)" },
    ],
    "base",
  );
  removeAfter(copy, fade, "base");
}
