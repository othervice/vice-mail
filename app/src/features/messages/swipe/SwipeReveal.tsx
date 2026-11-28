import { Lock, type LucideIcon } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cx } from "../../../components/cx";
import type { SwipeAction } from "../../../services/ipc";
import { ACTIONS } from "../../actions/registry";
import type { SwipeSide } from "./gesture";
import type { RowSwipePlan } from "./plan";

/**
 * Stage 24 (decision 0090): the colour of each action once the swipe is latched, with its label
 * colour (pairs checked in `tests/contrast.test.ts`), and the colour of its symbol before: read
 * and unread in the accent like the unread dot, the flag in `warning` like the row's flag, delete
 * in `danger`, archive in `success`.
 */
const LATCHED: Record<Exclude<SwipeAction, "none">, string> = {
  archive: "bg-success text-on-status",
  delete: "bg-danger text-on-danger",
  toggleRead: "bg-accent-fill text-on-accent",
  toggleFlag: "bg-warning text-on-status",
};

const SYMBOL: Record<Exclude<SwipeAction, "none">, string> = {
  archive: "text-success",
  delete: "text-danger",
  toggleRead: "text-accent",
  toggleFlag: "text-warning",
};

/** The actions a swipe can run (`plan.ts`), by their label in the action directory. */
const REVEAL_NAMES = ["archive", "delete", "deletePermanently", "markRead", "markUnread", "flag", "unflag"] as const;

function isRevealName(name: string): name is (typeof REVEAL_NAMES)[number] {
  return (REVEAL_NAMES as readonly string[]).includes(name);
}

function RevealIcon({ icon: Icon, tone, latched }: { icon: LucideIcon; tone: string | undefined; latched: boolean }) {
  return <Icon aria-hidden className={cx("size-(--ui-icon) shrink-0", tone)} strokeWidth={latched ? 2 : 1.75} />;
}

interface SwipeRevealProps {
  side: SwipeSide;
  latched: boolean;
  plan: RowSwipePlan;
}

/**
 * What lies behind a row while it is swiped: on the side the row uncovers, the action's symbol
 * and name. Before the mark on the quiet band of the list, the symbol in the action's colour and
 * fading in with the distance (`--swipe-progress`, set by `useRowSwipe`); from the mark on the
 * whole area takes the action's colour and the symbol grows a little: the latch. On a read-only
 * account a lock instead of the symbol and no colour, as the action will not run. Decoration
 * only: the swipe is a mouse and trackpad shortcut like the hover bar, its actions have their
 * keys and buttons.
 */
export function SwipeReveal({ side, latched, plan }: SwipeRevealProps) {
  const { t } = useTranslation();
  const definition = ACTIONS[plan.id];
  // The action's own symbol (it depends on the row: read or unread, flag or unflag).
  const icon = plan.readOnly ? Lock : definition.icon(plan.target.ctx);
  // A short name: the toolbar's names are too long for the edge of a narrow row.
  const name = definition.label(plan.target.ctx);
  const label = plan.readOnly ? t("swipe.reveal.readOnly") : isRevealName(name) ? t(`swipe.reveal.${name}`) : t(`actions.labels.${name}`);
  return (
    <div
      aria-hidden
      className={cx(
        "pointer-events-none absolute inset-0 flex items-center px-6 transition-colors",
        side === "left" ? "justify-end" : "justify-start",
        latched ? (plan.readOnly ? "bg-badge text-secondary" : LATCHED[plan.action]) : "bg-band text-secondary",
      )}
      data-swipe-reveal={side}
      data-latched={latched || undefined}
      data-testid="swipe-reveal"
    >
      {/* As wide as the uncovered area allows (`--swipe-offset`, set by useRowSwipe): a name that
          does not fit beside the symbol wraps to a second line, which is cut off, so it shows only
          whole and never under the row. */}
      <span
        className={cx(
          "swipe-reveal-label flex h-5 max-w-[calc(var(--swipe-offset,0px)-var(--ui-space-8))] flex-wrap items-center gap-x-2 overflow-hidden text-12 leading-5 font-semibold transition-transform",
          latched ? "scale-110" : "scale-100",
          side === "left" && "flex-row-reverse",
        )}
      >
        <RevealIcon icon={icon} tone={latched || plan.readOnly ? undefined : SYMBOL[plan.action]} latched={latched} />
        <span className="whitespace-nowrap" data-testid="swipe-reveal-label">
          {label}
        </span>
      </span>
    </div>
  );
}
