import { useMemo, useRef, type RefObject } from "react";
import { cx } from "../../components/cx";
import type { MailColors } from "../../services/ipc";
import { MailFrame } from "../reading/MessageBodyView";
import { useFrameHeight } from "../reading/frameHeight";

interface SignatureFrameProps {
  /** From the core, unchanged (`previewHtmlSignature`, `renderSignature`): CSP first, sanitised. */
  srcdoc: string;
  /** How the core showed the signature's colours, as for a mail (decision 0066). */
  colors: MailColors;
  /** The frame's name for screen readers. */
  title: string;
  "data-testid"?: string;
}

/** The nearest ancestor that scrolls (the settings page, the composer's writing area). */
function scrollParent(element: HTMLElement | null): HTMLElement | null {
  for (let node = element?.parentElement ?? null; node; node = node.parentElement) {
    if (/(auto|scroll)/.test(getComputedStyle(node).overflowY)) return node;
  }
  return element;
}

/**
 * Stage 28 (decision 0096): a signature as the core renders it for a message, in the mail
 * frame's sandbox (`allow-same-origin` only: nothing in it runs, the app reads its height). Never
 * raw HTML in the page: the HTML of an HTML signature reaches the screen only this way.
 *
 * Only shown, like the composer's signature has always been: no stop for the Tab key and no
 * pointer (its links open nothing anyway); screen readers still read it. As high as its content,
 * on the mail's own canvas: the white sheet for the colours as written, the surface for adapted
 * ones.
 */
export function SignatureFrame({ srcdoc, colors, title, ...rest }: SignatureFrameProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const boxRef = useRef<HTMLDivElement | null>(null);
  // Measuring keeps the scroll position of what scrolls around the frame.
  const scrollerRef = useMemo<RefObject<HTMLElement | null>>(
    () => ({
      get current() {
        return scrollParent(boxRef.current);
      },
    }),
    [],
  );
  useFrameHeight(frameRef, scrollerRef);
  const dark = colors !== "original";
  return (
    <div ref={boxRef} className={cx("pointer-events-none overflow-hidden rounded-control", dark ? "bg-surface" : "bg-mail-canvas")}>
      <MailFrame frameRef={frameRef} srcdoc={srcdoc} title={title} colors={colors} focusable={false} data-testid={rest["data-testid"] ?? "signature-frame"} />
    </div>
  );
}
