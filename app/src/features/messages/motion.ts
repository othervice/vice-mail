import { animate, motionCopy, removeAfter } from "../../components/motion";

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
  // Its place (the virtualizer's `transform`) and the swipe's state come with it.
  const copy = motionCopy(row, layer);
  if (!copy) return false;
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

/**
 * Ends the glide of `list` (`data-list-glide`): the marker goes, and rows still on their way to
 * their places are there at once. A glide that has begun goes on after the rule of app.css went,
 * and a page the engine takes for hidden (a covered window, a locked screen) gets no frames:
 * without this its rows would stay where they started, and be hit there, until the window shows
 * again. So the glide ends on time like every other motion (decision 0091). Nothing to do without
 * the marker.
 */
export function endGlide(list: HTMLElement): void {
  if (list.dataset["listGlide"] === undefined) return;
  delete list.dataset["listGlide"];
  for (const row of list.querySelectorAll("[data-index]")) {
    if (typeof row.getAnimations !== "function") continue;
    for (const animation of row.getAnimations()) {
      if ((animation as Partial<CSSTransition>).transitionProperty === "transform") animation.finish();
    }
  }
}

/** Fades in rows that appear below a conversation or bundle the user unfolds. */
export function fadeIn(row: Element): void {
  animate(row, [{ opacity: 0 }, { opacity: 1 }], "base");
}
