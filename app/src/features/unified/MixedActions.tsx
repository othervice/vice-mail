import type { QueryKey } from "@tanstack/react-query";
import { useLayoutEffect, useMemo, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import type { Account, Mailbox, MessageId, MessageListItem } from "../../services/ipc";
import { QuickActions } from "../actions/ActionButtons";
import { FolderActionOverlays, FolderMissingPrompt, useFolderActions, type FolderActions } from "../actions/FolderActions";
import { tagsOf } from "../actions/keywords";
import { folderMenuScope, MessageMenu, type MenuScope } from "../actions/MessageMenu";
import { QUICK_ACTIONS, type ActionContext, type ActionHost } from "../actions/registry";
import type { ShortcutPlatform } from "../actions/shortcuts";
import type { ActionController } from "../actions/useActionController";
import type { MessageListHandle, RowMenuRequest } from "../messages/MessageList";
import type { SwipeTarget } from "../messages/swipe/plan";
import { useOtherAccountFolders } from "../organize/transfer";

/** A folder of the mixed list: the account and folder its rows lie in. */
const scopeKey = (item: Pick<MessageListItem, "accountId" | "mailboxId">) => `${item.accountId}:${String(item.mailboxId)}`;

/** A folder that gets an action controller of its own. */
interface Scope {
  id: string;
  accountId: string;
  mailboxId: number;
}

const scopeOf = (item: Pick<MessageListItem, "accountId" | "mailboxId">): Scope => ({
  id: scopeKey(item),
  accountId: item.accountId,
  mailboxId: item.mailboxId,
});

interface ScopeControllerProps {
  id: string;
  account: Account;
  mailbox: Mailbox;
  mailboxes: readonly Mailbox[];
  list: RefObject<MessageListHandle | null>;
  conversations: boolean;
  listKey: QueryKey;
  loaded: readonly MessageListItem[];
  register: (id: string, actions: FolderActions | null) => void;
  onHidden: (id: string, ids: ReadonlySet<MessageId>) => void;
  onAsking: (id: string, asking: boolean) => void;
  promptSlot: HTMLElement | null;
  snoozeLeaves: boolean;
}

/**
 * The actions of one folder of a mixed list: its action controller (as in the folder's own view),
 * with the question for a missing folder, the pickers and dialogs it opens. The list reaches it
 * through `register` when a row's quick action or the context menu runs.
 */
function ScopeController({ id, account, mailbox, mailboxes, list, conversations, listKey, loaded, register, onHidden, onAsking, promptSlot, snoozeLeaves }: ScopeControllerProps) {
  const actions = useFolderActions({ account, mailbox, list, conversations, listKey, snoozeLeaves });
  const hiddenIds = actions.controller.hiddenIds;
  // The latest controller after every render: its hosts close over its current state.
  useLayoutEffect(() => {
    register(id, actions);
  });
  useLayoutEffect(
    () => () => {
      register(id, null);
    },
    [id, register],
  );
  useLayoutEffect(() => {
    onHidden(id, hiddenIds);
  }, [id, hiddenIds, onHidden]);
  const { missing, overlay, comfort } = actions.controller;
  const asking = Boolean(missing || overlay || comfort.snoozeItems || comfort.followUpItems || actions.transferRequest);
  useLayoutEffect(() => {
    onAsking(id, asking);
  }, [id, asking, onAsking]);
  const focusList = () => {
    list.current?.focus();
  };
  return (
    <>
      {promptSlot && createPortal(<FolderMissingPrompt actions={actions} mailboxes={mailboxes} focusList={focusList} />, promptSlot)}
      <FolderActionOverlays actions={actions} mailboxes={mailboxes} loaded={loaded} focusList={focusList} />
    </>
  );
}

interface MixedActionsOptions {
  accounts: readonly Account[];
  list: RefObject<MessageListHandle | null>;
  /** Decision 0039: the rows are conversations. */
  conversations: boolean;
  /** The messages the list has loaded. */
  items: readonly MessageListItem[];
  /** The mixed list's query, reloaded after actions that move rows out of it. */
  listKey: QueryKey;
  platform: ShortcutPlatform;
  /** Stage 24 (decision 0091): the list leaves out snoozed mail (the unified inbox, not search results). */
  snoozeLeaves?: boolean;
}

/**
 * Stage 21 (decision 0065): quick actions and the context menu in lists that mix folders and
 * accounts (the unified inbox, search results). Each folder among the rows gets the action
 * controller of its own view, so a row acts with its own account and folder: the same actions,
 * read-only reasons, undo and outbox states as in that folder. Folders stay once seen while the
 * list lives (their pickers and questions outlast their last row).
 *
 * Stage 27: a child row of an unfolded conversation (decision 0049) may lie in a folder none of the
 * rows lies in (the user's draft in Drafts, an answer in Sent). Its folder gets a controller when
 * an action asks for it; the action runs once that controller is there, never not at all.
 */
export function useMixedActions({ accounts, list, conversations, items, listKey, platform, snoozeLeaves = false }: MixedActionsOptions) {
  // Filled by the folders' controllers after they render; read when an action runs, never to
  // render (so a mutable map that stays the same object, not state).
  const [registry] = useState(() => new Map<string, FolderActions>());
  // Stage 27: actions asked for a folder before its controller registered, run when it does.
  const [waiting] = useState(() => new Map<string, ((actions: FolderActions) => void)[]>());
  const [hiddenBy, setHiddenBy] = useState<ReadonlyMap<string, ReadonlySet<MessageId>>>(new Map());
  /** Folders whose controller shows a question, a picker or a dialog: its keys win. */
  const [asking, setAsking] = useState<ReadonlySet<string>>(new Set());
  const [promptSlot, setPromptSlot] = useState<HTMLElement | null>(null);
  const [menu, setMenu] = useState<RowMenuRequest | null>(null);
  const [scopes, setScopes] = useState<readonly Scope[]>([]);
  // Every account's folders (no account has the empty id).
  const folders = useOtherAccountFolders("");
  const accountById = useMemo(() => new Map(accounts.map((account) => [account.id, account])), [accounts]);
  const mailboxesOf = (accountId: string) => folders.find((entry) => entry.account.id === accountId)?.mailboxes ?? [];
  const mailboxOf = (item: Pick<MessageListItem, "accountId" | "mailboxId">) => mailboxesOf(item.accountId).find((m) => m.id === item.mailboxId);

  const seen = new Set(scopes.map((scope) => scope.id));
  const added = new Map<string, Scope>();
  for (const item of items) {
    const id = scopeKey(item);
    if (!seen.has(id) && !added.has(id)) added.set(id, scopeOf(item));
  }
  if (added.size > 0) setScopes([...scopes, ...added.values()]);

  const register = useMemo(
    () => (id: string, actions: FolderActions | null) => {
      if (!actions) {
        registry.delete(id);
        return;
      }
      registry.set(id, actions);
      const queued = waiting.get(id);
      if (!queued) return;
      waiting.delete(id);
      for (const act of queued) act(actions);
    },
    [registry, waiting],
  );
  const onHidden = useMemo(
    () => (id: string, ids: ReadonlySet<MessageId>) => {
      setHiddenBy((current) => {
        if (current.get(id) === ids || (ids.size === 0 && !current.get(id)?.size)) return current;
        const next = new Map(current);
        next.set(id, ids);
        return next;
      });
    },
    [],
  );
  const onAsking = useMemo(
    () => (id: string, on: boolean) => {
      setAsking((current) => {
        if (current.has(id) === on) return current;
        const next = new Set(current);
        if (on) next.add(id);
        else next.delete(id);
        return next;
      });
    },
    [],
  );
  const hiddenIds = useMemo(() => new Set([...hiddenBy.values()].flatMap((ids) => [...ids])), [hiddenBy]);

  /**
   * Runs `act` with the folder's actions as they are now (at the click, not at the render). A
   * folder without a controller yet (stage 27: a child row's) gets one, and `act` waits for it.
   */
  const withActions = (scope: Scope, act: (actions: FolderActions) => void) => {
    const actions = registry.get(scope.id);
    if (actions) {
      act(actions);
      return;
    }
    waiting.set(scope.id, [...(waiting.get(scope.id) ?? []), act]);
    setScopes((current) => (current.some((known) => known.id === scope.id) ? current : [...current, scope]));
  };
  /** A host of the folder's controller (`pick`), looked up when an action runs. */
  const hostWith = (scope: Scope, pick: (controller: ActionController) => ActionHost): ActionHost => {
    const host = (act: (host: ActionHost) => void) => {
      withActions(scope, (actions) => {
        act(pick(actions.controller));
      });
    };
    return {
      apply: (action, rows) => {
        host((h) => {
          h.apply(action, rows);
        });
      },
      confirmDeletePermanently: (rows) => {
        host((h) => {
          h.confirmDeletePermanently(rows);
        });
      },
      openMove: (rows) => {
        host((h) => {
          h.openMove(rows);
        });
      },
      openTags: (rows) => {
        host((h) => {
          h.openTags(rows);
        });
      },
      undo: () => {
        host((h) => {
          h.undo();
        });
      },
      toggleSelect: () => {
        list.current?.toggleCursor();
      },
      selectAll: () => {
        list.current?.selectAll();
      },
      setPinned: (rows, pinned) => {
        host((h) => {
          h.setPinned(rows, pinned);
        });
      },
      openSnooze: (rows) => {
        host((h) => {
          h.openSnooze(rows);
        });
      },
      unsnooze: (rows) => {
        host((h) => {
          h.unsnooze(rows);
        });
      },
      openFollowUp: (rows) => {
        host((h) => {
          h.openFollowUp(rows);
        });
      },
      clearFollowUp: (rows) => {
        host((h) => {
          h.clearFollowUp(rows);
        });
      },
      setTask: (rows, mark) => {
        host((h) => {
          h.setTask(rows, mark);
        });
      },
      setReadingList: (rows, on) => {
        host((h) => {
          h.setReadingList(rows, on);
        });
      },
      blockSenders: (rows) => {
        host((h) => {
          h.blockSenders(rows);
        });
      },
    };
  };

  /** The host for rows of which `childIds` act alone (child rows of unfolded conversations). */
  const hostOf = (scope: Scope, childIds: ReadonlySet<MessageId>): ActionHost => hostWith(scope, (controller) => controller.hostFor(childIds));
  /**
   * Stage 31: the actions of the reading pane, for the row (`row`), a child row that acts alone
   * (`child`) or the one message a conversation shows (`message`). The pane goes with its row, before the core's answer; the folder's controller
   * stays and shows the question for a missing folder.
   */
  const paneHost = (item: MessageListItem, acts: "row" | "child" | "message"): ActionHost =>
    hostWith(scopeOf(item), (controller) =>
      acts === "row" ? controller.host : acts === "child" ? controller.hostFor(new Set([item.id])) : controller.messageHost,
    );

  const ctxOf = (rows: readonly MessageListItem[]): ActionContext | null => {
    const first = rows[0];
    const account = first ? accountById.get(first.accountId) : undefined;
    const mailbox = first ? mailboxOf(first) : undefined;
    return account && mailbox ? { account, mailbox, items: rows, canUndo: false } : null;
  };

  /** Quick actions of a row, with its own account and folder (`child`: it acts alone). */
  const renderQuickActions = (item: MessageListItem, _selected: boolean, child: boolean): ReactNode => {
    const ctx = ctxOf([item]);
    if (!ctx) return null;
    return <QuickActions ids={QUICK_ACTIONS} ctx={ctx} host={hostOf(scopeOf(item), child ? new Set([item.id]) : new Set())} platform={platform} />;
  };

  /** Stage 24 (decision 0090): what a swipe over a row acts with, like its quick actions. */
  const swipeTarget = (item: MessageListItem, child: boolean): SwipeTarget | null => {
    const ctx = ctxOf([item]);
    return ctx ? { ctx, host: hostOf(scopeOf(item), child ? new Set([item.id]) : new Set()) } : null;
  };

  /** The menu's scopes: the request's messages by account and folder. */
  const menuScopes = (request: RowMenuRequest): MenuScope[] => {
    const groups = new Map<string, MessageListItem[]>();
    for (const item of request.items) groups.set(scopeKey(item), [...(groups.get(scopeKey(item)) ?? []), item]);
    return [...groups.values()].flatMap((rows) => {
      const first = rows[0];
      const ctx = ctxOf(rows);
      if (!first || !ctx) return [];
      const folder = scopeOf(first);
      const childIds = new Set(rows.filter((row) => request.childIds.has(row.id)).map((row) => row.id));
      const scope = (act: (scope: MenuScope) => void) => {
        withActions(folder, (actions) => {
          act(folderMenuScope(actions, ctx, childIds));
        });
      };
      return [
        {
          ctx,
          host: hostOf(folder, childIds),
          moveTo: (target) => {
            scope((s) => {
              s.moveTo(target);
            });
          },
          copyTo: (target) => {
            scope((s) => {
              s.copyTo(target);
            });
          },
          setTag: (tag, on) => {
            scope((s) => {
              s.setTag(tag, on);
            });
          },
          snooze: (choice) => {
            scope((s) => {
              s.snooze(choice);
            });
          },
          followUp: (choice) => {
            scope((s) => {
              s.followUp(choice);
            });
          },
        },
      ];
    });
  };

  const element = (
    <>
      {scopes.map((scope) => {
        const account = accountById.get(scope.accountId);
        const mailbox = mailboxOf(scope);
        if (!account || !mailbox) return null;
        return (
          <ScopeController
            key={scope.id}
            id={scope.id}
            account={account}
            mailbox={mailbox}
            mailboxes={mailboxesOf(scope.accountId)}
            list={list}
            conversations={conversations}
            listKey={listKey}
            loaded={items}
            register={register}
            onHidden={onHidden}
            onAsking={onAsking}
            promptSlot={promptSlot}
            snoozeLeaves={snoozeLeaves}
          />
        );
      })}
      {menu && (
        <MessageMenu
          request={menu}
          scopes={menuScopes(menu)}
          platform={platform}
          knownTags={tagsOf([...items, ...menu.items])}
          onClose={() => {
            setMenu(null);
          }}
        />
      )}
    </>
  );

  return {
    hiddenIds,
    renderQuickActions,
    swipeTarget,
    onRowMenu: setMenu,
    element,
    /** For the reading pane (`MixedReading`). */
    pane: { host: paneHost, asking: asking.size > 0 },
    /** The question for a missing folder; the view puts it where it can be seen (`promptPlace`). */
    prompt: <div ref={setPromptSlot} className="contents" />,
  };
}

export type MixedPaneActions = ReturnType<typeof useMixedActions>["pane"];
