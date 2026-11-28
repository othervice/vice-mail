import { useLayoutEffect, useRef } from "react";
import { animate } from "./motion";

/**
 * Stage 24 (decision 0091): a counter changes without a jump. When its value changes, the new
 * number fades in from a nudge below its place, in the fast duration; nothing when it first shows
 * with its row, nothing under "reduce motion". The ref goes on the counter's own element (a flex
 * item, so it can move).
 */
export function useCountMotion<T extends Element>(value: number | string | null) {
  const ref = useRef<T>(null);
  const previous = useRef(value);
  useLayoutEffect(() => {
    if (previous.current === value) return;
    previous.current = value;
    if (ref.current) animate(ref.current, [{ opacity: 0.2, transform: "translateY(3px)" }, { opacity: 1, transform: "none" }], "fast");
  }, [value]);
  return ref;
}
