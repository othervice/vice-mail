import { animate, motionMs, removeAfter } from "../../components/motion";

/**
 * Stage 24 (decision 0091): motion of the message list. Rows that leave it because of an action
 * of the user in this window slide out while the gap closes; what sync changes appears and goes
 * without motion (a quiet list).
 *
 * The rows are positioned by the virtualizer (`transform` through the CSSOM) and leave the DOM
 * at once, as before: the selection, the keyboard and screen readers have the new list straight
 * away. What slides out is a copy of each leaving row in a layer of its own (no ids, no roles, no
 * pointer events, hidden from screen readers), and the rows below glide up because the list
 * carries `data-list-glide` for a moment (their position animates, app.css).
 */

/** Attributes a copy must not keep: it is no option, no target of anything, found by no test. */
const SCRUBBED = ["id", "role", "tabindex", "aria-selected", "aria-describedby", "aria-setsize", "aria-posinset", "aria-level", "aria-expanded", "aria-busy", "data-index", "data-testid", "draggable"];

function scrub(element: Element): void {
  for (const name of SCRUBBED) element.removeAttribute(name);
  for (const child of element.children) scrub(child);
}

/** Where a row slides, from where it is now (a swiped row from its offset). */
export interface SlideOut {
  /** The content's offset when the copy is taken, in CSS pixels. */
  from: number;
  /** Where it goes. */
  to: number;
}

/**
 * Copies `row` (a positioned row of the list) into `layer` (positioned like the rows) and slides
 * the copy's content from `slide.from` to `slide.to` while it fades. Returns whether it did
 * (nothing under reduced motion).
 */
export function slideOutCopy(row: HTMLElement, layer: HTMLElement, slide: SlideOut): boolean {
  if (motionMs("base") === 0) return false;
  const copy = row.cloneNode(true) as HTMLElement;
  scrub(copy);
  copy.setAttribute("aria-hidden", "true");
  copy.inert = true;
  // The inline style of the original is the CSSOM's (the CSP allows no style attributes); the
  // copy gets it the same way, whatever an engine makes of a cloned attribute.
  copy.removeAttribute("style");
  copy.style.transform = row.style.transform;
  const progress = row.style.getPropertyValue("--swipe-progress");
  if (progress) copy.style.setProperty("--swipe-progress", progress);
  layer.append(copy);
  const content = copy.querySelector<HTMLElement>(":scope > [data-swipe-content]");
  if (content) {
    content.removeAttribute("style");
    content.style.transform = `translate3d(${String(slide.to)}px, 0, 0)`;
    animate(content, [{ transform: `translate3d(${String(slide.from)}px, 0, 0)` }, { transform: `translate3d(${String(slide.to)}px, 0, 0)` }], "base");
  }
  const fade = animate(copy, [{ opacity: 1 }, { opacity: 0 }], "base");
  removeAfter(copy, fade, "base");
  return true;
}

/** How far a row slides that leaves without a swipe: a short way to the left, as archive swipes. */
export const LEAVE_DISTANCE = -48;

/** Fades in rows that appear below a conversation or bundle the user unfolds. */
export function fadeIn(row: Element): void {
  animate(row, [{ opacity: 0 }, { opacity: 1 }], "base");
}
