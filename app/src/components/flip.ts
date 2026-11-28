import { animate, motionMs } from "./motion";

/**
 * Stage 24 (decision 0091): parts of a flat list that open and close (the sidebar's sections,
 * "More", accounts, "More folders" and folder subtrees, which are rows of one flat tree each)
 * move smoothly: before the change the rows' places are taken, after it every row that moved
 * glides from its old place to the new one and every row that appeared fades in (FLIP). Rows
 * that went are gone at once; the gap they leave closes by the rows below gliding up. What the
 * rows are is a selector of leaves only (an animated container would move its rows twice).
 *
 * The change itself happens at once in the DOM, as before; the animation only runs on top of it,
 * in the next frame (after React's commit, before it is painted). Nothing under "reduce motion".
 */
export function flipNextFrame(container: HTMLElement | null, rows: string): void {
  if (!container || motionMs("base") === 0 || pending.has(container)) return;
  const before = new Map<Element, number>();
  for (const row of container.querySelectorAll(rows)) before.set(row, row.getBoundingClientRect().top);
  pending.add(container);
  requestAnimationFrame(() => {
    pending.delete(container);
    for (const row of container.querySelectorAll(rows)) {
      const top = before.get(row);
      if (top === undefined) {
        animate(row, [{ opacity: 0, transform: "translateY(-4px)" }, { opacity: 1, transform: "none" }], "base");
        continue;
      }
      const delta = top - row.getBoundingClientRect().top;
      if (Math.abs(delta) >= 1) animate(row, [{ transform: `translateY(${String(delta)}px)` }, { transform: "none" }], "base");
    }
  });
}

const pending = new WeakSet<HTMLElement>();

/** The sidebar's scrolling column, while it is mounted (`SidebarColumn`). */
let sidebar: HTMLElement | null = null;

export function setSidebarMotionRoot(element: HTMLElement | null): void {
  sidebar = element;
}

/** The sidebar's rows: the entries of its trees, and the hints between them. */
const SIDEBAR_ROWS = "li, p:not(li p)";

/** Called by the user's opening or closing of a part of the sidebar, right before it changes. */
export function beforeSidebarFold(): void {
  flipNextFrame(sidebar, SIDEBAR_ROWS);
}
