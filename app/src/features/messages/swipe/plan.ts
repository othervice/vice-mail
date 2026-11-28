import type { SwipeAction, SwipeActions } from "../../../services/ipc";
import { ACTIONS, actionState, type ActionContext, type ActionHost, type ActionId } from "../../actions/registry";
import type { SwipePlan, SwipeSide } from "./gesture";

/**
 * Stage 24 (decision 0090): what a swipe over a row runs is the row's quick action of that name,
 * with the same context and host as its hover bar (the row's own account and folder in mixed
 * lists, the conversation for a conversation row, the message alone for a child row). The view
 * that draws the hover bar gives both (`MessageList`'s `swipeTarget`).
 */
export interface SwipeTarget {
  ctx: ActionContext;
  host: ActionHost;
}

/** A swipe action resolved for one row: the quick action it runs there, and with what. */
export interface RowSwipePlan extends SwipePlan {
  id: ActionId;
  target: SwipeTarget;
}

/** The quick actions a swipe action stands for, the first one available on the row wins. */
const CANDIDATES: Record<Exclude<SwipeAction, "none">, readonly ActionId[]> = {
  archive: ["archive"],
  // In the trash the row's button deletes for good, after the question; so does the swipe.
  delete: ["delete", "deletePermanently"],
  toggleRead: ["toggleRead"],
  toggleFlag: ["toggleFlag"],
};

/** What `action` does on the row of `target`; null where it does nothing there (archive in the archive). */
export function planOf(action: SwipeAction, target: SwipeTarget): RowSwipePlan | null {
  if (action === "none") return null;
  for (const id of CANDIDATES[action]) {
    const state = actionState(ACTIONS[id], target.ctx);
    if (state.kind === "unavailable") continue;
    return { action, id, readOnly: state.kind === "readOnly", target };
  }
  return null;
}

/** Both directions of a row. */
export function plansOf(actions: SwipeActions, target: SwipeTarget): Record<SwipeSide, RowSwipePlan | null> {
  return { left: planOf(actions.left, target), right: planOf(actions.right, target) };
}

/**
 * Runs a latched swipe like the hover bar's button (`useRun` in ActionButtons): the action, or
 * on a read-only account the notice that explains why nothing happens.
 */
export function runPlan(plan: RowSwipePlan, readOnlyNotice: (accountId: string) => void): void {
  if (plan.readOnly) {
    readOnlyNotice(plan.target.ctx.account.id);
    return;
  }
  ACTIONS[plan.id].run(plan.target.ctx, plan.target.host);
}
