import { create } from "zustand";
import { toCoreError, type CoreError, type SwipeAction, type SwipeActions } from "../../../services/ipc";
import { saveUiPreferences } from "../../keyboard/uiPreferences";

/** The choices of each direction, in the order the settings offer them. */
export const SWIPE_ACTIONS: readonly SwipeAction[] = ["archive", "delete", "toggleRead", "toggleFlag", "none"];

/** Stage 24 (decision 0090): left archives, right marks read or unread, as in Apple Mail. */
export const DEFAULT_SWIPE_ACTIONS: SwipeActions = { left: "archive", right: "toggleRead" };

const isSwipeAction = (value: unknown): value is SwipeAction => SWIPE_ACTIONS.includes(value as SwipeAction);

/** What the core holds; a direction this version cannot read keeps its default. */
export function readSwipeActions(value: unknown): SwipeActions {
  const stored = typeof value === "object" && value !== null ? (value as Partial<Record<keyof SwipeActions, unknown>>) : {};
  return {
    left: isSwipeAction(stored.left) ? stored.left : DEFAULT_SWIPE_ACTIONS.left,
    right: isSwipeAction(stored.right) ? stored.right : DEFAULT_SWIPE_ACTIONS.right,
  };
}

interface SwipeState {
  actions: SwipeActions;
  /** The core refused the last change; the previous choice applies again. */
  saveError: CoreError | null;
  /** The user's choice: shown at once, saved to the core (rolled back if it refuses). */
  setActions: (actions: SwipeActions) => void;
  /** What the core holds (loaded, saved, or announced by `uiPreferencesChanged`). */
  applyStored: (actions: unknown) => void;
}

/**
 * Stage 24 (decision 0090): what swiping a row of a message list left and right does. A UI
 * preference of the core (`UiPreferences.swipeActions`), synced between devices like the text
 * size; `useUiPreferencesSync` fills the store from the core.
 */
export const useSwipeStore = create<SwipeState>()((set) => ({
  actions: DEFAULT_SWIPE_ACTIONS,
  saveError: null,
  setActions: (actions) => {
    set({ actions, saveError: null });
    saveUiPreferences({ swipeActions: actions }).catch((error: unknown) => {
      // The cache is back at the previous value; `applyStored` has put it on screen again.
      set({ saveError: toCoreError(error) });
    });
  },
  applyStored: (actions) => {
    set({ actions: readSwipeActions(actions) });
  },
}));
