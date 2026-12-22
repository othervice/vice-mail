import { useEffect } from "react";
import { desktopIpc } from "../../services/ipc";
import { saveOpenDrafts } from "../../stores/draftSaves";

/**
 * Stage 31: before this window closes or the app quits, the shell asks its page to save what was
 * typed and waits a moment for the answer. A page that never said it listens is not waited for,
 * so a failure here only means that the last seconds of typing are not saved, as in a crash.
 */
export function useDraftSaves(): void {
  useEffect(() => {
    let active = true;
    let stop: (() => void) | undefined;
    desktopIpc
      .onSaveDraftsAsked((request) => {
        void saveOpenDrafts()
          .then((saved) => desktopIpc.draftsSaved(request, !saved))
          .catch(() => undefined);
      })
      .then((unsubscribe) => {
        if (!active) {
          unsubscribe();
          return undefined;
        }
        stop = unsubscribe;
        return desktopIpc.draftSavesReady();
      })
      .catch(() => undefined);
    return () => {
      active = false;
      stop?.();
    };
  }, []);
}
