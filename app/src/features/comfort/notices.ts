import type { QueryClient } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { comfortIpc, contactsIpc, parityIpc, reminderIpc, spamIpc, toCoreError, type BlockedSender } from "../../services/ipc";
import { blockedSendersQueryKey } from "../blocked/queries";
import { refreshContacts } from "../contacts/queries";
import { useNoticeStore, type ComfortNotice } from "../../stores/notices";
import { refreshComfortLists } from "./queries";
import { formatSnoozeTime } from "./snooze";
import { undoAction } from "../actions/undo";

export interface ComfortNoticeText {
  text: string;
  detail: string | null;
  error: boolean;
  /** "Undo" of a snooze: brings the messages back at once. */
  undo: ((queryClient: QueryClient) => void) | null;
}

/** An "Undo" that did not work says so, instead of only taking its notice away. */
function undoFailed(e: unknown): void {
  useNoticeStore.getState().push({ kind: "error", context: "undo", error: toCoreError(e) });
}

/** What a stage 9 notice says, in the UI's language. */
export function comfortNoticeText(t: TFunction, language: string, notice: ComfortNotice): ComfortNoticeText {
  switch (notice.type) {
    case "snoozed": {
      const { messageIds } = notice;
      return {
        text: t("comfort.notices.snoozed", {
          count: notice.count,
          time: formatSnoozeTime(notice.until, Date.now(), language),
        }),
        detail: null,
        error: false,
        undo: (queryClient) => {
          void comfortIpc
            .unsnoozeMessages([...messageIds])
            .catch(undoFailed)
            .finally(() => {
              refreshComfortLists(queryClient, null);
            });
        },
      };
    }
    // Stage 20 (decision 0059): "Remind me if no reply".
    case "followUpSet": {
      const { messageIds } = notice;
      return {
        text: t("comfort.notices.followUpSet", {
          count: notice.count,
          time: formatSnoozeTime(notice.due, Date.now(), language),
        }),
        detail: notice.answered > 0 ? t("comfort.notices.followUpAnswered", { count: notice.answered }) : null,
        error: false,
        undo: (queryClient) => {
          void reminderIpc
            .clearFollowUp([...messageIds])
            .catch(undoFailed)
            .finally(() => {
              refreshComfortLists(queryClient, null);
            });
        },
      };
    }
    case "followUpCleared":
      return { text: t("comfort.notices.followUpCleared", { count: notice.count }), detail: null, error: false, undo: null };
    // Stage 16: the reading list and blocked senders (texts in `organize.notices`).
    case "readingListAdded":
    case "readingListRemoved":
      return { text: t(`organize.notices.${notice.type}`, { count: notice.count }), detail: null, error: false, undo: null };
    case "sendersBlocked": {
      const addresses = [...notice.addresses];
      return {
        text: t("organize.notices.senderBlocked", { count: addresses.length, address: addresses[0] ?? "" }),
        detail: null,
        error: false,
        undo: (queryClient) => {
          void (async () => {
            let list: BlockedSender[] | null = null;
            let failure: unknown = null;
            for (const address of addresses) {
              try {
                list = await parityIpc.unblockSender(address);
              } catch (e) {
                failure ??= e;
              }
            }
            if (failure !== null) undoFailed(failure);
            if (list) queryClient.setQueryData(blockedSendersQueryKey, list);
            else void queryClient.invalidateQueries({ queryKey: blockedSendersQueryKey });
            refreshComfortLists(queryClient, null);
          })();
        },
      };
    }
    // Stage 17 (decision 0050): "Mark as spam" on a contact.
    case "contactSpam": {
      const { email, undo } = notice;
      return {
        text:
          notice.moved > 0
            ? t("contacts.view.notices.spamMoved", { name: notice.name, count: notice.moved })
            : t("contacts.view.notices.spam", { name: notice.name }),
        detail: notice.kept > 0 ? t("contacts.view.notices.kept", { count: notice.kept }) : null,
        error: false,
        undo: (queryClient) => {
          void contactsIpc
            .undoContactSpam(email, undo)
            .catch(undoFailed)
            .finally(() => {
              refreshContacts(queryClient);
              void queryClient.invalidateQueries({ queryKey: blockedSendersQueryKey });
              refreshComfortLists(queryClient, null);
            });
        },
      };
    }
    case "contactNotSpam":
      return { text: t("contacts.view.notices.notSpam", { name: notice.name }), detail: null, error: false, undo: null };
    // Stage 22 (decision 0077): the learning spam filter on new mail.
    case "spamFiltered": {
      const { accountId, batch } = notice;
      return {
        text:
          notice.moved > 0
            ? t("spam.notices.moved", { count: notice.moved })
            : t("spam.notices.marked", { count: notice.marked }),
        detail: notice.moved > 0 ? t("spam.notices.movedDetail") : t("spam.notices.markedDetail"),
        error: false,
        undo:
          notice.moved > 0 && batch !== null
            ? (queryClient) => {
                void undoAction(queryClient, { accountId, batches: [batch] });
              }
            : null,
      };
    }
    case "spamCleared": {
      const { messageIds } = notice;
      return {
        text: t("spam.notices.cleared", { count: messageIds.length }),
        detail: null,
        error: false,
        undo: (queryClient) => {
          void spamIpc
            .markLocally([...messageIds], true)
            .catch(undoFailed)
            .finally(() => {
              void queryClient.invalidateQueries({ queryKey: ["spam", "verdict"] });
              void queryClient.invalidateQueries({ queryKey: ["messages"] });
            });
        },
      };
    }
    case "failed":
      if (notice.what === "readingList" || notice.what === "block") {
        return {
          text: t(notice.what === "block" ? "organize.notices.blockFailed" : "organize.notices.readingListFailed"),
          detail:
            notice.error.code === "invalid_argument"
              ? t(notice.what === "block" ? "organize.notices.noAddress" : "organize.notices.noMessageId")
              : t(`errors.codes.${notice.error.code}.title`),
          error: true,
          undo: null,
        };
      }
      return {
        text: t(`comfort.notices.failed.${notice.what}`),
        detail:
          notice.error.code === "invalid_argument" && notice.what !== "unsnooze"
            ? t("comfort.notices.noMessageId")
            : t(`errors.codes.${notice.error.code}.title`),
        error: true,
        undo: null,
      };
    case "ruleSkipped":
      return {
        text: t("comfort.notices.ruleSkipped", { name: notice.ruleName, count: notice.count }),
        detail: t(`comfort.rules.skipped.${notice.reason}`),
        error: true,
        undo: null,
      };
    default:
      return { text: t(`comfort.notices.${notice.type}`, { count: notice.count }), detail: null, error: false, undo: null };
  }
}
