// The only module that talks to the core. It is also the only module allowed to import the
// generated bindings and `@tauri-apps/api` (enforced by ESLint `no-restricted-imports`).
//
// Command names, argument names, result types and the event name come from the bindings that
// tauri-specta generates from Rust, so a rename on the Rust side breaks the TypeScript build.
import {
  commands,
  events,
  MARK_READ_DELAY_MS,
  MAX_ACTION_MESSAGES,
  type Account,
  type AccountColor,
  type AccountId,
  type AccountSettings,
  type AccountState,
  type AccountStatus,
  type ActionKind,
  type ActionResult,
  type Address,
  type AppInfo,
  type AttachmentInfo,
  type BatchId,
  type BodyFormat,
  type BodyUnavailableReason,
  type Capabilities,
  type ConflictReason,
  type ConnectionTestResult,
  type CoreEvent,
  type DiscoveryResult,
  type DiscoverySource,
  type ErrorCode,
  type IpcError,
  type LanguagePreference,
  type LinkInfo,
  type LinkOpened,
  type LinkWarning,
  type ListCursor,
  type MailAction,
  type Mailbox,
  type MailboxId,
  type MailboxRole,
  type MarkReadOnOpen,
  type MessageActivity,
  type MessageBody,
  type MessageId,
  type MessageListItem,
  type MessagePage,
  type MessageProblem,
  type MessageRef,
  type MessageView,
  type MessageViewHeader,
  type OpenAttachmentResult,
  type OperationId,
  type OperationInfo,
  type OperationKind,
  type OperationNotice,
  type OperationState,
  type OutboxCounts,
  type Platform,
  type WindowBackdrop,
  type Preferences,
  type PrefetchPeriod,
  type PrefetchSettings,
  type PrefetchState,
  type PrefetchStatus,
  type ProviderHint,
  type ReadingPreferences,
  type RemoteContentScope,
  type RenderToken,
  type RoleSource,
  type SaveAttachmentResult,
  type Security,
  type ServerSettings,
  type StartupProblem,
  type SyncProgress,
  type TextSegment,
  type ThemePreference,
} from "../generated/bindings";

export { MARK_READ_DELAY_MS, MAX_ACTION_MESSAGES };

export type {
  Account,
  AccountColor,
  AccountId,
  AccountSettings,
  AccountState,
  AccountStatus,
  ActionKind,
  ActionResult,
  Address,
  AppInfo,
  AttachmentInfo,
  BatchId,
  BodyFormat,
  BodyUnavailableReason,
  Capabilities,
  ConflictReason,
  ConnectionTestResult,
  CoreEvent,
  DiscoveryResult,
  DiscoverySource,
  ErrorCode,
  IpcError,
  LanguagePreference,
  LinkInfo,
  LinkOpened,
  LinkWarning,
  ListCursor,
  MailAction,
  Mailbox,
  MailboxId,
  MailboxRole,
  MarkReadOnOpen,
  MessageActivity,
  MessageBody,
  MessageId,
  MessageListItem,
  MessagePage,
  MessageProblem,
  MessageRef,
  MessageView,
  MessageViewHeader,
  OpenAttachmentResult,
  OperationId,
  OperationInfo,
  OperationKind,
  OperationNotice,
  OperationState,
  OutboxCounts,
  Platform,
  WindowBackdrop,
  Preferences,
  PrefetchPeriod,
  PrefetchSettings,
  PrefetchState,
  PrefetchStatus,
  ProviderHint,
  ReadingPreferences,
  RemoteContentScope,
  RenderToken,
  RoleSource,
  SaveAttachmentResult,
  Security,
  ServerSettings,
  StartupProblem,
  SyncProgress,
  TextSegment,
  ThemePreference,
};

/** Every error code the core can send. `satisfies` plus the check below keep it complete. */
export const ERROR_CODES = [
  "internal",
  "invalid_argument",
  "not_found",
  "database",
  "database_too_new",
  "auth_failed",
  "cert_untrusted",
  "cert_name_mismatch",
  "cert_expired",
  "tls_failed",
  "starttls_unavailable",
  "connection_refused",
  "connection_timeout",
  "connection_lost",
  "dns_failed",
  "protocol",
  "server_rejected",
  "read_only",
  "unsupported_server",
  "keychain",
  "account_exists",
  "missing_mailbox",
  "confirmation_required",
  "not_undoable",
  "invalid_keyword",
  "send_rejected",
  "send_unclear",
  "invalid_address",
  "attachment_too_large",
  "send_in_progress",
  "sync_wrong_passphrase",
  "sync_not_set_up",
  "sync_already_set_up",
  "sync_key_changed",
  "sync_key_invalid",
  "sync_off",
  "sync_key_missing",
  "send_missed",
  "message_too_large",
  "ai_off",
  "ai_consent_required",
  "ai_not_permitted",
  "ai_cancelled",
  "ai_unreachable",
  "ai_unauthorized",
  "ai_busy",
  "ai_refused",
  "ai_failed",
  // Stage 9 (decision 0027): opening `.eml` files.
  "eml_too_large",
  "eml_invalid",
  "eml_unreadable",
  // Stage 7: saved searches.
  "saved_search_exists",
  "saved_search_limit",
  // Stage 16 (decision 0036): attachment previews.
  "preview_unsupported",
  "preview_too_large",
  "preview_damaged",
  // Stage 15 (decision 0037): in-app updates.
  "update_check_failed",
  "update_download_failed",
  "update_signature_invalid",
  "update_install_failed",
  "update_not_ready",
  // Stage 14 (decision 0042): sign-in with Microsoft and Google.
  "oauth_unavailable",
  "oauth_cancelled",
  "oauth_timeout",
  "oauth_denied",
  "oauth_failed",
  "oauth_sign_in_required",
  // Stage 15: "Export diagnostics…".
  "diagnostics_write_failed",
  // Stage 14 (decision 0041): JMAP.
  "jmap_unavailable",
  // Stage 20 (decision 0060): the mailbox on the server is full.
  "over_quota",
  // Stage 28 (decision 0096): HTML signatures.
  "signature_too_large",
  "signature_image_refused",
  "signature_file_unreadable",
] as const satisfies readonly ErrorCode[];

// Fails to compile when the core adds an error code that is missing above.
type MissingErrorCode = Exclude<ErrorCode, (typeof ERROR_CODES)[number]>;
const errorCodesAreComplete: [MissingErrorCode] extends [never] ? true : never = true;
void errorCodesAreComplete;

/**
 * A failed core call. It carries the typed `IpcError` fields, so it can be used wherever an
 * `IpcError` is expected, and it is a real `Error` for stack traces and TanStack Query.
 */
export class CoreError extends Error implements IpcError {
  readonly code: ErrorCode;
  readonly detail: string | null;

  constructor(error: IpcError) {
    super(error.message);
    this.name = "CoreError";
    this.code = error.code;
    this.detail = error.detail;
  }
}

export function isIpcError(value: unknown): value is IpcError {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v["code"] === "string" &&
    (ERROR_CODES as readonly string[]).includes(v["code"]) &&
    typeof v["message"] === "string" &&
    (v["detail"] === null || typeof v["detail"] === "string")
  );
}

const FRAMEWORK_ERROR_MESSAGE = "The app core rejected the request.";

/**
 * Framework failures (unknown command, bad argument, ACL denial) reject with a plain string,
 * not with an `IpcError`, even though the generated type claims otherwise. They become `internal`.
 */
export function toCoreError(value: unknown): CoreError {
  if (value instanceof CoreError) return value;
  if (isIpcError(value)) return new CoreError(value);
  const detail = value instanceof Error ? value.message : String(value);
  return new CoreError({ code: "internal", message: FRAMEWORK_ERROR_MESSAGE, detail });
}

type SpectaResult<T> = { status: "ok"; data: T } | { status: "error"; error: IpcError };

async function call<T>(start: () => Promise<SpectaResult<T>>): Promise<T> {
  let result: SpectaResult<T>;
  try {
    result = await start();
  } catch (e) {
    // The generated runtime rethrows `Error` instances (e.g. no Tauri runtime present).
    throw toCoreError(e);
  }
  if (result.status === "error") throw toCoreError(result.error);
  return result.data;
}

/** Commands without a result answer `null`; callers only need to know that they finished. */
async function done(result: Promise<null>): Promise<void> {
  await result;
}

export type Unsubscribe = () => void;

export const ipc = {
  getAppInfo: (): Promise<AppInfo> => call(() => commands.getAppInfo()),
  /** Stage 22 (decision 0079): `mica` when Windows 11 draws Mica behind this window's chrome. */
  getWindowBackdrop: (): Promise<WindowBackdrop> => call(() => commands.getWindowBackdrop()),
  /** What kept the local database from opening at this start; `null` when it opened. */
  getStartupProblem: (): Promise<StartupProblem | null> => call(() => commands.getStartupProblem()),
  getPreferences: (): Promise<Preferences> => call(() => commands.getPreferences()),
  setPreferences: (preferences: Preferences): Promise<Preferences> =>
    call(() => commands.setPreferences(preferences)),

  listAccounts: (): Promise<Account[]> => call(() => commands.listAccounts()),
  /** Built-in provider table only; never touches the network. */
  discoverKnownProvider: (email: string): Promise<DiscoveryResult> =>
    call(() => commands.discoverKnownProvider(email)),
  /** Contacts DNS and `autoconfig.<domain>`: only call this after the user clicked for it. */
  discoverOnline: (email: string): Promise<DiscoveryResult> => call(() => commands.discoverOnline(email)),
  testConnection: (settings: AccountSettings, password: string): Promise<ConnectionTestResult> =>
    call(() => commands.testConnection(settings, password)),
  addAccount: (settings: AccountSettings, password: string): Promise<Account> =>
    call(() => commands.addAccount(settings, password)),
  removeAccount: (accountId: AccountId): Promise<void> => done(call(() => commands.removeAccount(accountId))),
  retryAccount: (accountId: AccountId): Promise<void> => done(call(() => commands.retryAccount(accountId))),
  updatePassword: (accountId: AccountId, password: string): Promise<void> =>
    done(call(() => commands.updatePassword(accountId, password))),
  listMailboxes: (accountId: AccountId): Promise<Mailbox[]> => call(() => commands.listMailboxes(accountId)),
  setMailboxRole: (mailboxId: MailboxId, role: MailboxRole): Promise<Mailbox[]> =>
    call(() => commands.setMailboxRole(mailboxId, role)),
  listMessages: (mailboxId: MailboxId, cursor: ListCursor | null, limit: number): Promise<MessagePage> =>
    call(() => commands.listMessages(mailboxId, cursor, limit)),

  /**
   * Answers at once: a rendered body, `loading` (wait for `messageBodyAvailable`) or `unavailable`.
   * Stage 21 (decision 0066): `scheme` is the theme the mail is shown on (light by default).
   */
  getMessage: (messageId: MessageId, format: BodyFormat, scheme: MailScheme = "light"): Promise<MessageView> =>
    call(() => commands.getMessage(messageId, format, scheme)),
  /** The core fetches the external images itself and renders again. `sender` also remembers the sender. */
  loadRemoteContent: (messageId: MessageId, scope: RemoteContentScope, scheme: MailScheme = "light"): Promise<MessageView> =>
    call(() => commands.loadRemoteContent(messageId, scope, scheme)),
  listRemoteContentSenders: (accountId: AccountId): Promise<string[]> =>
    call(() => commands.listRemoteContentSenders(accountId)),
  revokeRemoteContent: (accountId: AccountId, sender: string): Promise<void> =>
    done(call(() => commands.revokeRemoteContent(accountId, sender))),
  /** The real target of a clicked link. The UI never learns it any other way. */
  describeLink: (renderToken: RenderToken, index: number): Promise<LinkInfo> =>
    call(() => commands.describeLink(renderToken, index)),
  /**
   * Opens a link after the user confirmed the target: http(s) in the system browser
   * (`{ kind: "opened" }`); a `mailto:` link comes back as a compose request for the composer.
   */
  openLink: (renderToken: RenderToken, index: number): Promise<LinkOpened> =>
    call(() => commands.openLink(renderToken, index)),
  /** The core shows the system's save dialog. */
  saveAttachment: (messageId: MessageId, index: number): Promise<SaveAttachmentResult> =>
    call(() => commands.saveAttachment(messageId, index)),
  /** `confirmedExecutable` only after the user confirmed the warning for this attachment. */
  openAttachment: (messageId: MessageId, index: number, confirmedExecutable: boolean): Promise<OpenAttachmentResult> =>
    call(() => commands.openAttachment(messageId, index, confirmedExecutable)),
  getPrefetchSettings: (): Promise<PrefetchSettings> => call(() => commands.getPrefetchSettings()),
  setPrefetchSettings: (settings: PrefetchSettings): Promise<PrefetchSettings> =>
    call(() => commands.setPrefetchSettings(settings)),
  getPrefetchStatus: (accountId: AccountId): Promise<PrefetchStatus> => call(() => commands.getPrefetchStatus(accountId)),

  getReadingPreferences: (): Promise<ReadingPreferences> => call(() => commands.getReadingPreferences()),
  setReadingPreferences: (preferences: ReadingPreferences): Promise<ReadingPreferences> =>
    call(() => commands.setReadingPreferences(preferences)),

  /**
   * One user action on messages of one account (at most `MAX_ACTION_MESSAGES`). Local at once,
   * then sent to the server. `requestId` is a fresh UUID per user action: the same id twice
   * records nothing new.
   */
  applyAction: (action: MailAction, messages: MessageRef[], requestId: string): Promise<ActionResult> =>
    call(() => commands.applyAction(action, messages, requestId)),
  /** The "Undo" of the notice: cancels what is still queued, sends counter-operations for the rest. */
  undoAction: (batch: BatchId): Promise<ActionResult> => call(() => commands.undoAction(batch)),
  /** Queues the creation of a folder; it appears with `mailboxesChanged` once the server made it. */
  createMailbox: (accountId: AccountId, path: string, role: MailboxRole | null): Promise<ActionResult> =>
    call(() => commands.createMailbox(accountId, path, role)),
  /**
   * Stage 18: a new folder `name` below `parentId`, or at the top of the account (null), through
   * the outbox; the core computes its path with the server's delimiter. It appears with
   * `mailboxesChanged` once the server made it.
   */
  createFolder: (accountId: AccountId, parentId: MailboxId | null, name: string): Promise<ActionResult> =>
    call(() => commands.createFolder(accountId, parentId, name)),
  /** Stage 18: lists the account's folders on the server again now ("Reload folders from server"). */
  reloadFolders: (accountId: AccountId): Promise<void> => done(call(() => commands.reloadFolders(accountId))),
  /** A folder of the user's own gets `name` (one level, within its parent) through the outbox. */
  renameMailbox: (accountId: AccountId, mailboxId: MailboxId, name: string): Promise<ActionResult> =>
    call(() => commands.renameMailbox(accountId, mailboxId, name)),
  /** A folder of the user's own without subfolders is deleted with its mail, through the outbox. */
  deleteMailbox: (accountId: AccountId, mailboxId: MailboxId): Promise<ActionResult> =>
    call(() => commands.deleteMailbox(accountId, mailboxId)),
  /**
   * Stage 21 (decision 0063): every unread message of these folders of one account marked as
   * read, local at once, then one operation per folder; one batch for "Undo". `requestId` as in
   * `applyAction`.
   */
  markMailboxesRead: (accountId: AccountId, mailboxIds: MailboxId[], requestId: string): Promise<ActionResult> =>
    call(() => commands.markMailboxesRead(accountId, mailboxIds, requestId)),
  /** Activity view, newest first, keyset-paged by the last `id`. `limit` 1..500. */
  listOperations: (accountId: AccountId, before: OperationId | null, limit: number): Promise<OperationInfo[]> =>
    call(() => commands.listOperations(accountId, before, limit)),
  retryOperation: (operationId: OperationId): Promise<ActionResult> => call(() => commands.retryOperation(operationId)),
  discardOperation: (operationId: OperationId): Promise<void> => done(call(() => commands.discardOperation(operationId))),
  getOutboxCounts: (accountId: AccountId): Promise<OutboxCounts> => call(() => commands.getOutboxCounts(accountId)),
  /** The user's per-account switch. Off: queued operations fail with `read_only` and are reverted. */
  setWritesEnabled: (accountId: AccountId, enabled: boolean): Promise<Account> =>
    call(() => commands.setWritesEnabled(accountId, enabled)),
  /**
   * Stage 22 (decision 0078): the accounts in this order for every list of accounts; left out
   * ones follow in their order. Answers them in their new order; synchronised.
   */
  reorderAccounts: (accountIds: AccountId[]): Promise<Account[]> => call(() => commands.reorderAccounts(accountIds)),
  /**
   * Stage 22 (decision 0078): the account's name in the lists (trimmed, at most
   * `ACCOUNT_NAME_MAX_CHARS`); empty shows its address. Never the sender name of its identities.
   */
  renameAccount: (accountId: AccountId, name: string): Promise<Account> => call(() => commands.renameAccount(accountId, name)),

  /** Subscribes to the typed event stream of the core. Resolves once the listener is registered. */
  onCoreEvent: async (handler: (event: CoreEvent) => void): Promise<Unsubscribe> => {
    try {
      return await events.coreEvent.listen((e) => {
        handler(e.payload);
      });
    } catch (e) {
      throw toCoreError(e);
    }
  },
};

// ---- Stage 12 (AI over MCP) and stage 11 (settings sync): commands, types, constants ----
import {
  commands as mcpSyncCommands,
  MAX_MCP_ACCESS_PAGE,
  MAX_MCP_CLIENT_NAME_CHARS,
  MAX_MCP_CLIENTS,
  MCP_ACCESS_MAX_ENTRIES,
  MCP_ACCESS_RETENTION_DAYS,
  MIN_SYNC_PASSPHRASE_CHARS,
  SETTINGS_SYNC_FOLDER,
  type McpAccessEntry,
  type McpAccessId,
  type McpAccessOutcome,
  type McpAccessPage,
  type McpAccountAccess,
  type McpAccountShare,
  type McpClientConfig,
  type McpClientCreated,
  type McpClientInfo,
  type McpClientKind,
  type McpConnectionTest,
  type McpHelperInfo,
  type McpHostState,
  type McpRefusal,
  type McpSettingsInfo,
  type McpSetup,
  type McpStatus,
  type McpTestProblem,
  type McpTool,
  type PasswordRequest,
  type PasswordRequestAccount,
  type PasswordRequestAccountState,
  type PasswordRequestState,
  type PasswordTransfer,
  type PasswordTransferState,
  type SettingsSyncPreview,
  type SettingsSyncState,
  type SettingsSyncStatus,
  type SyncDevice,
  type SyncKindCount,
  type SyncQuestion,
  type SyncServerChange,
} from "../generated/bindings";

export {
  MAX_MCP_ACCESS_PAGE,
  MAX_MCP_CLIENT_NAME_CHARS,
  MAX_MCP_CLIENTS,
  MCP_ACCESS_MAX_ENTRIES,
  MCP_ACCESS_RETENTION_DAYS,
  MIN_SYNC_PASSPHRASE_CHARS,
  SETTINGS_SYNC_FOLDER,
};

export type {
  McpAccessEntry,
  McpAccessId,
  McpAccessOutcome,
  McpAccessPage,
  McpAccountAccess,
  McpAccountShare,
  McpClientConfig,
  McpClientCreated,
  McpClientInfo,
  McpClientKind,
  McpConnectionTest,
  McpHelperInfo,
  McpHostState,
  McpRefusal,
  McpSettingsInfo,
  McpSetup,
  McpStatus,
  McpTestProblem,
  McpTool,
  PasswordRequest,
  PasswordRequestAccount,
  PasswordRequestAccountState,
  PasswordRequestState,
  PasswordTransfer,
  PasswordTransferState,
  SettingsSyncPreview,
  SettingsSyncState,
  SettingsSyncStatus,
  SyncDevice,
  SyncKindCount,
  SyncQuestion,
  SyncServerChange,
};

/** Commands that cannot fail on the Rust side still reject on framework errors (no runtime, ACL). */
async function infallible<T>(start: () => Promise<T>): Promise<T> {
  try {
    return await start();
  } catch (e) {
    throw toCoreError(e);
  }
}

/** Stage 12: the local MCP server for AI clients. Off until the user turns it on. */
export const mcpIpc = {
  getSettings: (): Promise<McpSettingsInfo> => call(() => mcpSyncCommands.getMcpSettings()),
  /** `false` is the emergency stop: the endpoint goes, every open connection closes at once. */
  setEnabled: (enabled: boolean): Promise<McpSettingsInfo> => call(() => mcpSyncCommands.setMcpEnabled(enabled)),
  setAccountAccess: (accountId: AccountId, access: McpAccountAccess): Promise<McpSettingsInfo> =>
    call(() => mcpSyncCommands.setMcpAccountAccess(accountId, access)),
  /** The token and the filled-in configurations come only here, once. Never log or keep them. */
  createClient: (name: string): Promise<McpClientCreated> => call(() => mcpSyncCommands.createMcpClient(name)),
  revokeClient: (clientId: string): Promise<McpSettingsInfo> => call(() => mcpSyncCommands.revokeMcpClient(clientId)),
  listClients: (): Promise<McpClientInfo[]> => call(() => mcpSyncCommands.listMcpClients()),
  /** The configurations with the placeholder `<token>`. */
  getSetup: (): Promise<McpSetup> => infallible(() => mcpSyncCommands.getMcpSetup()),
  /** Access log, newest first, keyset-paged by `nextCursor`. `limit` 1..`MAX_MCP_ACCESS_PAGE`. */
  listAccess: (before: McpAccessId | null, limit: number): Promise<McpAccessPage> =>
    call(() => mcpSyncCommands.listMcpAccess(before, limit)),
  getStatus: (): Promise<McpStatus> => infallible(() => mcpSyncCommands.getMcpStatus()),
  /** Starts the helper with a temporary client; takes about a second, at most 20 s. */
  testConnection: (): Promise<McpConnectionTest> => call(() => mcpSyncCommands.testMcpConnection()),
};

/** Stage 11: settings sync through an encrypted folder in one of the user's mailboxes. */
export const settingsSyncIpc = {
  getStatus: (): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.getSettingsSyncStatus()),
  /** First device. `sync_already_set_up` means: join instead. */
  enable: (accountId: AccountId, passphrase: string): Promise<SettingsSyncStatus> =>
    call(() => mcpSyncCommands.enableSettingsSync(accountId, passphrase)),
  /** Checks the passphrase and plans the merge; writes nothing. The key waits for `join`. */
  previewJoin: (accountId: AccountId, passphrase: string): Promise<SettingsSyncPreview> =>
    call(() => mcpSyncCommands.previewSettingsSyncJoin(accountId, passphrase)),
  join: (): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.joinSettingsSync()),
  syncNow: (): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.syncSettingsNow()),
  resolveQuestion: (accountId: AccountId, remove: boolean): Promise<SettingsSyncStatus> =>
    call(() => mcpSyncCommands.resolveSyncQuestion(accountId, remove)),
  /**
   * Decision 0040: another device changed the account's servers. `apply` takes them (writing off,
   * the password is removed and asked for again); otherwise this device keeps its servers.
   */
  /** `change` as it was shown: refused (`not_found`) if other servers wait by now. */
  resolveServerChange: (change: SyncServerChange, apply: boolean): Promise<SettingsSyncStatus> =>
    call(() => mcpSyncCommands.resolveServerChange(change, apply)),
  changePassphrase: (passphrase: string): Promise<void> =>
    done(call(() => mcpSyncCommands.changeSettingsSyncPassphrase(passphrase))),
  /** New key from this device; the other devices need the new passphrase. */
  reset: (passphrase: string): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.resetSettingsSync(passphrase)),
  disable: (): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.disableSettingsSync()),
  setDeviceName: (name: string): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.setSyncDeviceName(name)),
  /**
   * Stage 22 (decision 0076): asks another device of the sync for the passwords of the accounts
   * that wait for theirs here. The code to compare arrives in the status (`passwordTransfer`).
   */
  startPasswordTransfer: (): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.startPasswordTransfer()),
  /** Ends this device's request, or closes how the last one ended. */
  cancelPasswordTransfer: (): Promise<SettingsSyncStatus> => call(() => mcpSyncCommands.cancelPasswordTransfer()),
  /** Answers another device's request; its code follows in `passwordRequests`. */
  openPasswordRequest: (requestId: string): Promise<SettingsSyncStatus> =>
    call(() => mcpSyncCommands.openPasswordRequest(requestId)),
  /** After the codes matched: sends the passwords of these accounts (same servers only). */
  givePasswords: (requestId: string, accountIds: AccountId[]): Promise<SettingsSyncStatus> =>
    call(() => mcpSyncCommands.givePasswords(requestId, accountIds)),
  declinePasswordRequest: (requestId: string): Promise<SettingsSyncStatus> =>
    call(() => mcpSyncCommands.declinePasswordRequest(requestId)),
};

// ---- Stage 7 (search, threads, unified inbox, account groups, identities) ----
import {
  commands as searchCommands,
  MAX_SEARCH_PAGE,
  MAX_THREAD_MESSAGES,
  type AccountGroup,
  type AccountGroupId,
  type IdentityId,
  type IdentityInfo,
  type IdentityInput,
  type SearchHighlights,
  type SearchHit,
  type SearchIndexState,
  type SearchIndexStatus,
  type SearchPage,
  type SearchProblem,
  type SearchProblemCode,
  type SearchRequest,
  type SearchScope,
  type SearchTermInfo,
  type SearchTermKind,
  type ServerSearchResult,
  type TextRange,
  type ThreadEntry,
  type ThreadListItem,
  type ThreadPage,
  type ThreadView,
  type UnifiedView,
} from "../generated/bindings";

export { MAX_SEARCH_PAGE, MAX_THREAD_MESSAGES };

export type {
  AccountGroup,
  AccountGroupId,
  IdentityId,
  IdentityInfo,
  IdentityInput,
  SearchHighlights,
  SearchHit,
  SearchIndexState,
  SearchIndexStatus,
  SearchPage,
  SearchProblem,
  SearchProblemCode,
  SearchRequest,
  SearchScope,
  SearchTermInfo,
  SearchTermKind,
  ServerSearchResult,
  TextRange,
  ThreadEntry,
  ThreadListItem,
  ThreadPage,
  ThreadView,
  UnifiedView,
};

/** Stage 7: full-text search, conversations, the unified inbox, account groups and identities. */
export const searchIpc = {
  /** Local full-text search. Problems of the query come back in the page, not as an error. */
  search: (request: SearchRequest): Promise<SearchPage> => call(() => searchCommands.search(request)),
  /** IMAP SEARCH over the read-only connection, for messages whose body is not stored locally. */
  searchOnServer: (request: SearchRequest): Promise<ServerSearchResult> =>
    call(() => searchCommands.searchOnServer(request)),
  getSearchIndexStatus: (): Promise<SearchIndexStatus> => call(() => searchCommands.getSearchIndexStatus()),
  rebuildSearchIndex: (): Promise<SearchIndexStatus> => call(() => searchCommands.rebuildSearchIndex()),

  /** Conversations of one folder, newest first. `limit` 1..500. */
  listThreads: (mailboxId: MailboxId, cursor: ListCursor | null, limit: number): Promise<ThreadPage> =>
    call(() => searchCommands.listThreads(mailboxId, cursor, limit)),
  listUnifiedThreads: (view: UnifiedView, cursor: ListCursor | null, limit: number): Promise<ThreadPage> =>
    call(() => searchCommands.listUnifiedThreads(view, cursor, limit)),
  /** Open a thread by one of its messages, never by a stored thread id (ids change on merges). */
  getThread: (messageId: MessageId, mailboxId: MailboxId | null): Promise<ThreadView> =>
    call(() => searchCommands.getThread(messageId, mailboxId)),
  /** The inboxes of every visible account (or of a group), mixed by date. */
  listUnifiedInbox: (view: UnifiedView, cursor: ListCursor | null, limit: number): Promise<MessagePage> =>
    call(() => searchCommands.listUnifiedInbox(view, cursor, limit)),
  /** Stage 23 (decision 0087): the Sent folders of every visible account (or of a group), mixed by date. */
  listUnifiedSent: (view: UnifiedView, cursor: ListCursor | null, limit: number): Promise<MessagePage> =>
    call(() => searchCommands.listUnifiedSent(view, cursor, limit)),
  /** Stage 23 (decision 0087): their conversations, newest first. */
  listUnifiedSentThreads: (view: UnifiedView, cursor: ListCursor | null, limit: number): Promise<ThreadPage> =>
    call(() => searchCommands.listUnifiedSentThreads(view, cursor, limit)),

  listAccountGroups: (): Promise<AccountGroup[]> => call(() => searchCommands.listAccountGroups()),
  createAccountGroup: (name: string, accountIds: AccountId[]): Promise<AccountGroup> =>
    call(() => searchCommands.createAccountGroup(name, accountIds)),
  /** Replaces name and members. */
  updateAccountGroup: (groupId: AccountGroupId, name: string, accountIds: AccountId[]): Promise<AccountGroup> =>
    call(() => searchCommands.updateAccountGroup(groupId, name, accountIds)),
  deleteAccountGroup: (groupId: AccountGroupId): Promise<void> =>
    done(call(() => searchCommands.deleteAccountGroup(groupId))),
  /** On this device only; the account keeps syncing. */
  listHiddenAccounts: (): Promise<AccountId[]> => call(() => searchCommands.listHiddenAccounts()),
  setAccountHidden: (accountId: AccountId, hidden: boolean): Promise<void> =>
    done(call(() => searchCommands.setAccountHidden(accountId, hidden))),

  /** The default first. */
  listIdentities: (accountId: AccountId): Promise<IdentityInfo[]> => call(() => searchCommands.listIdentities(accountId)),
  addIdentity: (accountId: AccountId, identity: IdentityInput): Promise<IdentityInfo> =>
    call(() => searchCommands.addIdentity(accountId, identity)),
  updateIdentity: (identityId: IdentityId, identity: IdentityInput): Promise<IdentityInfo> =>
    call(() => searchCommands.updateIdentity(identityId, identity)),
  /** Answers with all identities of the account, the new default first. */
  setDefaultIdentity: (identityId: IdentityId): Promise<IdentityInfo[]> =>
    call(() => searchCommands.setDefaultIdentity(identityId)),
  /** The default identity cannot be deleted (`invalid_argument`). */
  deleteIdentity: (identityId: IdentityId): Promise<void> => done(call(() => searchCommands.deleteIdentity(identityId))),
  getReplyIdentity: (messageId: MessageId): Promise<IdentityInfo> => call(() => searchCommands.getReplyIdentity(messageId)),
};

// ---- Stage 5 (composer, drafts, sending, outbox view, compose settings) ----
import {
  commands as composeCommands,
  DEFAULT_SEND_DELAY_SECS,
  LARGE_ATTACHMENT_WARNING_BYTES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  MAX_CONTACT_SUGGESTIONS,
  MAX_SEND_DELAY_SECS,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_CHUNK_BYTES,
  type AccountSendSettings,
  type ComposeFormat,
  type ComposeIdentity,
  type ComposeSettings,
  type ContactSuggestion,
  type Draft,
  type DraftAttachment,
  type DraftId,
  type DraftKind,
  type DraftServerState,
  type DraftState,
  type DraftSummary,
  type DraftUpdate,
  type NewDraft,
  type OutgoingMail,
  type QuoteLanguage,
  type QuotePosition,
  type SenderAccount,
  type SendState,
  type SentCopyMode,
  type UnclearDecision,
  type UploadId,
} from "../generated/bindings";

export {
  DEFAULT_SEND_DELAY_SECS,
  LARGE_ATTACHMENT_WARNING_BYTES,
  MAX_ATTACHMENT_BYTES,
  MAX_ATTACHMENTS,
  MAX_CONTACT_SUGGESTIONS,
  MAX_SEND_DELAY_SECS,
  MAX_UPLOAD_BYTES,
  MAX_UPLOAD_CHUNK_BYTES,
};

export type {
  AccountSendSettings,
  ComposeFormat,
  ComposeIdentity,
  ComposeSettings,
  ContactSuggestion,
  Draft,
  DraftAttachment,
  DraftId,
  DraftKind,
  DraftServerState,
  DraftState,
  DraftSummary,
  DraftUpdate,
  NewDraft,
  OutgoingMail,
  QuoteLanguage,
  QuotePosition,
  SenderAccount,
  SendState,
  SentCopyMode,
  UnclearDecision,
  UploadId,
};

/** A piece of a file as base64 (JSON has no bytes); the native encoder where the engine has one. */
function toBase64(bytes: Uint8Array): string {
  const native = (bytes as Uint8Array & { toBase64?: () => string }).toBase64;
  if (typeof native === "function") return native.call(bytes);
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

/** A dropped entry the page cannot read (a folder, a file that went away): like a path that is no file. */
function unreadable(file: File): CoreError {
  return new CoreError({ code: "invalid_argument", message: `${file.name} is not a file that can be read`, detail: null });
}

/**
 * Stage 23 (decision 0082): hands files dropped on a window to the core as bytes, in pieces of
 * `MAX_UPLOAD_CHUNK_BYTES`, so neither side holds a large file at once. Answers their upload ids
 * in order; a command then takes them like files from the system dialog. On a failure the
 * uploads begun so far are discarded. The page never learns or names a path.
 */
async function uploadFiles(files: readonly File[]): Promise<UploadId[]> {
  const ids: UploadId[] = [];
  try {
    for (const file of files) {
      // Too large for any draft: the core refuses it before a byte is read (`attachment_too_large`).
      const id = await call(() => composeCommands.beginFileUpload(file.name, Math.min(file.size, MAX_UPLOAD_BYTES + 1)));
      ids.push(id);
      let offset = 0;
      while (offset < file.size) {
        let bytes: Uint8Array;
        try {
          bytes = new Uint8Array(await file.slice(offset, offset + MAX_UPLOAD_CHUNK_BYTES).arrayBuffer());
        } catch {
          throw unreadable(file);
        }
        if (bytes.length === 0) throw unreadable(file);
        const piece = toBase64(bytes);
        const at = offset;
        offset = await call(() => composeCommands.appendFileUpload(id, at, piece));
      }
    }
    return ids;
  } catch (e) {
    await Promise.all(ids.map((id) => composeCommands.discardFileUpload(id).catch(() => undefined)));
    throw toCoreError(e);
  }
}

/**
 * Drafts and sending (docs/decisions/0018). Drafts are saved by the composer (`saveDraft`
 * debounced); the core sends the server copy itself. Sending goes through the outbox and waits
 * for the undo delay first.
 */
export const composeIpc = {
  /** A new, reply, reply-all or forward draft (recipients, identity, quote prepared by the core). */
  createDraft: (request: NewDraft): Promise<Draft> => call(() => composeCommands.createDraft(request)),
  getDraft: (draftId: DraftId): Promise<Draft> => call(() => composeCommands.getDraft(draftId)),
  /** Local save; call it debounced while typing and on blur. `send_in_progress` while frozen. */
  saveDraft: (draftId: DraftId, update: DraftUpdate): Promise<Draft> =>
    call(() => composeCommands.saveDraft(draftId, update)),
  /** The composer closed: the server copy follows now. Call after a final `saveDraft`. */
  closeDraft: (draftId: DraftId): Promise<Draft> => call(() => composeCommands.closeDraft(draftId)),
  /** Discards the draft, its files and its server copy. */
  deleteDraft: (draftId: DraftId): Promise<void> => done(call(() => composeCommands.deleteDraft(draftId))),
  listDrafts: (accountId: AccountId | null): Promise<DraftSummary[]> => call(() => composeCommands.listDrafts(accountId)),
  /** A message of the Drafts folder as a local draft (also one of another program). */
  openDraftFromMessage: (messageId: MessageId): Promise<Draft> =>
    call(() => composeCommands.openDraftFromMessage(messageId)),
  /** The system file dialog (in Rust); cancelling answers the unchanged draft. */
  pickAttachments: (draftId: DraftId): Promise<Draft> => call(() => composeCommands.pickAttachments(draftId)),
  /** Stage 23 (decision 0082): files dropped on the window, handed over as bytes and attached. */
  attachFiles: async (draftId: DraftId, files: readonly File[]): Promise<Draft> => {
    const uploads = await uploadFiles(files);
    return call(() => composeCommands.addUploadedAttachments(draftId, uploads));
  },
  removeDraftAttachment: (draftId: DraftId, attachmentId: string): Promise<Draft> =>
    call(() => composeCommands.removeDraftAttachment(draftId, attachmentId)),
  /** `requestId`: a fresh UUID per press of "Send" (the same id twice sends once). */
  sendDraft: (draftId: DraftId, requestId: string): Promise<OutgoingMail> =>
    call(() => composeCommands.sendDraft(draftId, requestId)),
  /** Undo within the delay, or "Edit" of a failed or unclear send: the draft is editable again. */
  cancelSend: (draftId: DraftId): Promise<Draft> => call(() => composeCommands.cancelSend(draftId)),
  /** The outbox view of an account, newest first, keyset-paged by `operationId`. `limit` 1..500. */
  listOutgoing: (accountId: AccountId, before: OperationId | null, limit: number): Promise<OutgoingMail[]> =>
    call(() => composeCommands.listOutgoing(accountId, before, limit)),
  /** The user's answer to `sendNeedsDecision`; `send_again` only after an explicit confirmation. */
  resolveUnclearSend: (operationId: OperationId, decision: UnclearDecision): Promise<OutgoingMail> =>
    call(() => composeCommands.resolveUnclearSend(operationId, decision)),
  getComposeSettings: (): Promise<ComposeSettings> => call(() => composeCommands.getComposeSettings()),
  setComposeSettings: (settings: ComposeSettings): Promise<ComposeSettings> =>
    call(() => composeCommands.setComposeSettings(settings)),
  getSendSettings: (accountId: AccountId): Promise<AccountSendSettings> => call(() => composeCommands.getSendSettings(accountId)),
  setSentCopyMode: (accountId: AccountId, mode: SentCopyMode): Promise<AccountSendSettings> =>
    call(() => composeCommands.setSentCopyMode(accountId, mode)),
  listComposeIdentities: (accountId: AccountId): Promise<ComposeIdentity[]> =>
    call(() => composeCommands.listComposeIdentities(accountId)),
  /** Stage 29 (decision 0097): every account with its sender addresses, in the sidebar's order. */
  listSenderAddresses: (): Promise<SenderAccount[]> => call(() => composeCommands.listSenderAddresses()),
  /**
   * Stage 29: the draft goes out from this identity; one of another account moves the draft there
   * (`read_only` for an account without writes, `send_in_progress` while it is sent or scheduled).
   */
  setDraftSender: (draftId: DraftId, identityId: IdentityId): Promise<Draft> =>
    call(() => composeCommands.setDraftSender(draftId, identityId)),
  /** Plain text without "-- "; null or blank removes it. */
  setIdentitySignature: (identityId: IdentityId, signature: string | null): Promise<ComposeIdentity> =>
    call(() => composeCommands.setIdentitySignature(identityId, signature)),
  /** Autocomplete from addresses of earlier mail. `limit` 1..`MAX_CONTACT_SUGGESTIONS`. */
  searchContacts: (query: string, limit: number): Promise<ContactSuggestion[]> =>
    call(() => composeCommands.searchContacts(query, limit)),
};

// ---- Stage 9 (inbox comfort: categories, bundles, snooze, pins, tasks, rules, notifications) ----
import {
  commands as comfortCommands,
  type BadgeMode,
  type BundleKey,
  type BundleSummary,
  type CategoryDecision,
  type CategoryReason,
  type DateSection,
  type DateSectionKind,
  type InboxCursor,
  type InboxFilter,
  type InboxPage,
  type InboxRow,
  type InboxScope,
  type InboxSettings,
  type InboxTop,
  type MailRule,
  type MarkScope,
  type MessageCategory,
  type MessageCategoryInfo,
  type NotificationSettings,
  type NotificationTexts,
  type NotifyCategories,
  type QuietHours,
  type RuleAction,
  type RuleCondition,
  type RuleId,
  type RuleInput,
  type RuleSkipReason,
  type SenderChip,
  type SenderKey,
  type SenderKeyKind,
  type SenderRule,
  type SnoozeChoice,
  type SnoozeMark,
  type SnoozeResult,
  type SnoozeTimes,
  type TaskFilter,
  type TaskMark,
  type TextMatchOp,
} from "../generated/bindings";

export type {
  BadgeMode,
  BundleKey,
  BundleSummary,
  CategoryDecision,
  CategoryReason,
  DateSection,
  DateSectionKind,
  InboxCursor,
  InboxFilter,
  InboxPage,
  InboxRow,
  InboxScope,
  InboxSettings,
  InboxTop,
  MailRule,
  MarkScope,
  MessageCategory,
  MessageCategoryInfo,
  NotificationSettings,
  NotificationTexts,
  NotifyCategories,
  QuietHours,
  RuleAction,
  RuleCondition,
  RuleId,
  RuleInput,
  RuleSkipReason,
  SenderChip,
  SenderKey,
  SenderKeyKind,
  SenderRule,
  SnoozeChoice,
  SnoozeMark,
  SnoozeResult,
  SnoozeTimes,
  TaskFilter,
  TaskMark,
  TextMatchOp,
};

/** Stage 9 commands without a typed error on the Rust side still reject on framework errors. */
async function comfortPlain<T>(start: () => Promise<T>): Promise<T> {
  try {
    return await start();
  } catch (e) {
    throw toCoreError(e);
  }
}

/** Stage 9: the sorted inbox, snooze, pins, tasks, sender and local rules, notifications. */
export const comfortIpc = {
  /** One page of rows (messages, bundles, continued bundles); `top` only without a cursor. `limit` counts messages. */
  listInbox: (scope: InboxScope, cursor: InboxCursor | null, limit: number): Promise<InboxPage> =>
    call(() => comfortCommands.listInbox(scope, cursor, limit)),
  /** One category of the inbox, or the important senders ("Show all"). */
  listInboxFiltered: (scope: InboxScope, filter: InboxFilter, cursor: ListCursor | null, limit: number): Promise<MessagePage> =>
    call(() => comfortCommands.listInboxFiltered(scope, filter, cursor, limit)),
  getInboxSettings: (): Promise<InboxSettings> => call(() => comfortCommands.getInboxSettings()),
  /** `inboxChanged` follows. */
  setInboxSettings: (settings: InboxSettings): Promise<InboxSettings> =>
    call(() => comfortCommands.setInboxSettings(settings)),

  /** "Why here?" and the keys "always as …" can use. */
  getMessageCategory: (messageId: MessageId): Promise<MessageCategoryInfo> =>
    call(() => comfortCommands.getMessageCategory(messageId)),
  /** `null` removes the correction. Applied to every message in the background, then `inboxChanged`. */
  setSenderCategory: (key: SenderKey, category: MessageCategory | null): Promise<SenderRule | null> =>
    call(() => comfortCommands.setSenderCategory(key, category)),
  setSenderImportant: (key: SenderKey, important: boolean): Promise<SenderRule | null> =>
    call(() => comfortCommands.setSenderImportant(key, important)),
  listSenderRules: (): Promise<SenderRule[]> => call(() => comfortCommands.listSenderRules()),
  deleteSenderRule: (id: string): Promise<void> => done(call(() => comfortCommands.deleteSenderRule(id))),

  /** The times the snooze menu offers now (system time zone). */
  getSnoozeTimes: (): Promise<SnoozeTimes> => comfortPlain(() => comfortCommands.getSnoozeTimes()),
  /** Local, plus a `$Snoozed` keyword through the outbox where writes are on. Never moves mail. */
  snoozeMessages: (messageIds: MessageId[], choice: SnoozeChoice): Promise<SnoozeResult> =>
    call(() => comfortCommands.snoozeMessages(messageIds, choice)),
  /** Waiting ones come back now; returned ones lose their mark. */
  unsnoozeMessages: (messageIds: MessageId[]): Promise<void> =>
    done(call(() => comfortCommands.unsnoozeMessages(messageIds))),
  /** Local only, no keyword on the server. */
  setPinned: (messageIds: MessageId[], pinned: boolean): Promise<void> =>
    done(call(() => comfortCommands.setPinned(messageIds, pinned))),
  /** A task, done, or no task (`null`). */
  setTask: (messageIds: MessageId[], mark: TaskMark | null): Promise<void> =>
    done(call(() => comfortCommands.setTask(messageIds, mark))),
  listSnoozed: (scope: MarkScope): Promise<MessageListItem[]> => call(() => comfortCommands.listSnoozed(scope)),
  listPinned: (scope: MarkScope): Promise<MessageListItem[]> => call(() => comfortCommands.listPinned(scope)),
  /** Flagged on the server (`\Flagged`, JMAP `$flagged`) in any folder but Trash and Junk, newest first. */
  listFlagged: (scope: MarkScope): Promise<MessageListItem[]> => call(() => comfortCommands.listFlagged(scope)),
  listTasks: (scope: MarkScope, filter: TaskFilter): Promise<MessageListItem[]> =>
    call(() => comfortCommands.listTasks(scope, filter)),

  /** Local rules, by position. They run only while the app runs. */
  listRules: (): Promise<MailRule[]> => call(() => comfortCommands.listRules()),
  createRule: (input: RuleInput): Promise<MailRule> => call(() => comfortCommands.createRule(input)),
  updateRule: (id: RuleId, input: RuleInput): Promise<MailRule> => call(() => comfortCommands.updateRule(id, input)),
  deleteRule: (id: RuleId): Promise<void> => done(call(() => comfortCommands.deleteRule(id))),
  reorderRules: (ids: RuleId[]): Promise<MailRule[]> => call(() => comfortCommands.reorderRules(ids)),

  getNotificationSettings: (): Promise<NotificationSettings> => call(() => comfortCommands.getNotificationSettings()),
  setNotificationSettings: (settings: NotificationSettings): Promise<NotificationSettings> =>
    call(() => comfortCommands.setNotificationSettings(settings)),
  /** The texts of system notifications in the UI's language: at start and on every language change. */
  setNotificationTexts: (texts: NotificationTexts): Promise<void> =>
    comfortPlain(() => comfortCommands.setNotificationTexts(texts)),
};

// ---- Stage 9 part B (extras: unsubscribe, invitations, export, print, default mail app, mailto) ----
import {
  commands as extrasCommands,
  type AttendeeRole,
  type CalendarEvent,
  type CalendarInvite,
  type CalendarInviteInfo,
  type CalendarPerson,
  type CalendarProblem,
  type CalendarProblemCode,
  type CalendarRecurrence,
  type CalendarTime,
  type ComposeRequest,
  type DefaultMailApp,
  type DefaultMailAppOutcome,
  type EventStatus,
  type MailtoField,
  type MailtoNotice,
  type MessageExtras,
  type ParticipationStatus,
  type RecurrenceFrequency,
  type UnsubscribeMethod,
  type UnsubscribeOptions,
  type UnsubscribeOutcome,
} from "../generated/bindings";

export type {
  AttendeeRole,
  CalendarEvent,
  CalendarInvite,
  CalendarInviteInfo,
  CalendarPerson,
  CalendarProblem,
  CalendarProblemCode,
  CalendarRecurrence,
  CalendarTime,
  ComposeRequest,
  DefaultMailApp,
  DefaultMailAppOutcome,
  EventStatus,
  MailtoField,
  MailtoNotice,
  MessageExtras,
  ParticipationStatus,
  RecurrenceFrequency,
  UnsubscribeMethod,
  UnsubscribeOptions,
  UnsubscribeOutcome,
};

/** Stage 9 part B commands without a typed error on the Rust side still reject on framework errors. */
async function extrasPlain<T>(start: () => Promise<T>): Promise<T> {
  try {
    return await start();
  } catch (e) {
    throw toCoreError(e);
  }
}

/**
 * Stage 9 part B: what the reading pane offers besides the body (unsubscribing, calendar
 * invitations, `.eml` export, printing), the default mail app and `mailto:` links.
 */
export const extrasIpc = {
  /** Unsubscribe options and invitations (these only once `bodyComplete`), plus the category. */
  getMessageExtras: (messageId: MessageId): Promise<MessageExtras> =>
    call(() => extrasCommands.getMessageExtras(messageId)),
  /**
   * Only after the user's click: `oneClick` POSTs (RFC 8058), `mailto` answers the composer's
   * fields (nothing is sent), `web` opens the page in the system browser after the UI asked.
   */
  unsubscribe: (messageId: MessageId, method: UnsubscribeMethod): Promise<UnsubscribeOutcome> =>
    call(() => extrasCommands.unsubscribe(messageId, method)),
  /** Hands the calendar part to the system's calendar app (a read-only `.ics`). */
  openInvite: (messageId: MessageId, partId: number): Promise<void> =>
    done(call(() => extrasCommands.openInvite(messageId, partId))),
  /** The system's save dialog, then the raw message as `.eml`; null when the user cancelled. */
  exportMessage: (messageId: MessageId): Promise<string | null> => call(() => extrasCommands.exportMessage(messageId)),
  /** The system's print dialog for the window ("Save as PDF" is there); print styles pick the message. */
  printWindow: (): Promise<void> => done(call(() => extrasCommands.printWindow())),
  getDefaultMailApp: (): Promise<DefaultMailApp> => extrasPlain(() => extrasCommands.getDefaultMailApp()),
  setDefaultMailApp: (): Promise<DefaultMailAppOutcome> => extrasPlain(() => extrasCommands.setDefaultMailApp()),
  /** The `mailto:` links the app was started with; once at start, later ones come as `composeRequested`. */
  takeLaunchLinks: (): Promise<ComposeRequest[]> => extrasPlain(() => extrasCommands.takeLaunchLinks()),
};

// ---- Stage 10 (composer complete: send later, size, inline images, paste, signatures, templates, contacts) ----
import {
  commands as stage10Commands,
  type CleanedPaste,
  type ContactAddressInfo,
  type ContactDuplicate,
  type ContactEntry,
  type ContactMergeRequest,
  type ContactPage,
  type DraftSizeCheck,
  type DuplicateReason,
  type FilledTemplateInfo,
  type HtmlSignatureInput,
  type HtmlSignaturePreview,
  type HtmlSignatureReport,
  type IdentitySignatureDefaults,
  type InlineImagesAdded,
  type MissedSendDecision,
  type RenderedSignature,
  type SanitizeReport,
  type SavedHtmlSignature,
  type SavedSignature,
  type SavedTemplate,
  type SendLater,
  type SignatureId,
  type SignatureImageData,
  type SignatureImageInfo,
  type SignatureImageNote,
  type SignatureImageProblem,
  type SignatureInfo,
  type SignatureInput,
  type SignatureKind,
  type TemplateFillProblem,
  type TemplateId,
  type TemplateInfo,
  type TemplateInput,
} from "../generated/bindings";

export type {
  CleanedPaste,
  ContactAddressInfo,
  ContactDuplicate,
  ContactEntry,
  ContactMergeRequest,
  ContactPage,
  DraftSizeCheck,
  DuplicateReason,
  FilledTemplateInfo,
  HtmlSignatureInput,
  HtmlSignaturePreview,
  HtmlSignatureReport,
  IdentitySignatureDefaults,
  InlineImagesAdded,
  MissedSendDecision,
  RenderedSignature,
  SanitizeReport,
  SavedHtmlSignature,
  SavedSignature,
  SavedTemplate,
  SendLater,
  SignatureId,
  SignatureImageData,
  SignatureImageInfo,
  SignatureImageNote,
  SignatureImageProblem,
  SignatureInfo,
  SignatureInput,
  SignatureKind,
  TemplateFillProblem,
  TemplateId,
  TemplateInfo,
  TemplateInput,
};

/**
 * Stage 10 limits of the core, exported by the bindings since decision 0025: a missed send is
 * one more than this past its time, "send later" at most this far ahead (366 days), one inline
 * image at most this big, signature images per signature, each and together.
 */
export {
  MAX_INLINE_IMAGE_BYTES,
  MAX_SCHEDULE_AHEAD_MS,
  MAX_SIGNATURE_IMAGE_BYTES,
  MAX_SIGNATURE_IMAGES,
  MAX_SIGNATURE_IMAGES_BYTES,
  MISSED_SEND_GRACE_MS,
} from "../generated/bindings";
/** Pasted HTML above this goes in as plain text (the core refuses it with `invalid_argument`). */
export const MAX_PASTE_BYTES = 2 * 1024 * 1024;
/** `listContacts` takes 1..200 per page. */
export const MAX_CONTACT_PAGE = 200;

/**
 * Stage 10, the composer's own commands: send later (local: only while the app runs and is
 * online), the SMTP size check, inline images, cleaning pasted HTML and forwarding as `.eml`
 * (`createDraft` with `forward_as_attachment`).
 */
export const composerIpc = {
  /** `requestId`: a fresh UUID per click. `sendAt` in the future, at most 366 days ahead. */
  scheduleSend: (draftId: DraftId, requestId: string, when: SendLater): Promise<OutgoingMail> =>
    call(() => stage10Commands.scheduleSend(draftId, requestId, when)),
  /** Waiting and missed scheduled sends of every account, earliest first. Ask once at start. */
  listScheduledSends: (): Promise<OutgoingMail[]> => call(() => stage10Commands.listScheduledSends()),
  /** A new time, or `null` = send now (after the usual undo delay). */
  rescheduleSend: (operationId: OperationId, when: SendLater | null): Promise<OutgoingMail> =>
    call(() => stage10Commands.rescheduleSend(operationId, when)),
  /** The answer to a missed send; `null` after `keep_as_draft`. */
  resolveMissedSend: (operationId: OperationId, decision: MissedSendDecision): Promise<OutgoingMail | null> =>
    call(() => stage10Commands.resolveMissedSend(operationId, decision)),
  /** The built message against the SMTP server's SIZE limit (the first call may take up to 15 s). */
  checkDraftSize: (draftId: DraftId): Promise<DraftSizeCheck> => call(() => stage10Commands.checkDraftSize(draftId)),
  /** The system dialog with an image filter (in Rust); cancelling answers `added: []`. */
  pickInlineImages: (draftId: DraftId): Promise<InlineImagesAdded> => call(() => stage10Commands.pickInlineImages(draftId)),
  /** Stage 23 (decision 0082): image files dropped on the window, as bytes, into the text. */
  addInlineImageFiles: async (draftId: DraftId, files: readonly File[]): Promise<InlineImagesAdded> => {
    const uploads = await uploadFiles(files);
    return call(() => stage10Commands.addUploadedInlineImages(draftId, uploads));
  },
  /** A `data:` URL to show an inline image in the editor; never saved into the body. */
  inlineImageData: (draftId: DraftId, attachmentId: string): Promise<string> =>
    call(() => stage10Commands.inlineImageData(draftId, attachmentId)),
  /** Pasted HTML as editor HTML: no script, style, image or external reference. */
  cleanPastedHtml: (html: string): Promise<CleanedPaste> => call(() => stage10Commands.cleanPastedHtml(html)),
};

/** Stage 10: the signature pool, the defaults per identity, and templates with placeholders. */
export const snippetsIpc = {
  listSignatures: (): Promise<SignatureInfo[]> => call(() => stage10Commands.listSignatures()),
  saveSignature: (signature: SignatureInput): Promise<SavedSignature> => call(() => stage10Commands.saveSignature(signature)),
  deleteSignature: (signatureId: SignatureId): Promise<void> => done(call(() => stage10Commands.deleteSignature(signatureId))),
  getIdentitySignatureDefaults: (identityId: IdentityId): Promise<IdentitySignatureDefaults> =>
    call(() => stage10Commands.getIdentitySignatureDefaults(identityId)),
  setIdentitySignatureDefaults: (
    identityId: IdentityId,
    newSignature: SignatureId | null,
    replySignature: SignatureId | null,
  ): Promise<IdentitySignatureDefaults> =>
    call(() => stage10Commands.setIdentitySignatureDefaults(identityId, newSignature, replySignature)),
  /** The system dialog (in Rust); new images are the last entries. Save the signature first. */
  pickSignatureImages: (signatureId: SignatureId): Promise<SignatureInfo> =>
    call(() => stage10Commands.pickSignatureImages(signatureId)),
  /** Stage 23 (decision 0082): image files dropped on the window, as bytes. Save the signature first. */
  addSignatureImageFiles: async (signatureId: SignatureId, files: readonly File[]): Promise<SignatureInfo> => {
    const uploads = await uploadFiles(files);
    return call(() => stage10Commands.addUploadedSignatureImages(signatureId, uploads));
  },
  removeSignatureImage: (signatureId: SignatureId, contentId: string): Promise<SignatureInfo> =>
    call(() => stage10Commands.removeSignatureImage(signatureId, contentId)),
  signatureImageData: (signatureId: SignatureId): Promise<SignatureImageData[]> =>
    call(() => stage10Commands.signatureImageData(signatureId)),
  /**
   * Stage 28 (decision 0096): the live preview of an HTML signature's source for `scheme`, with
   * what cleaning removes and the images it would load from the network. Saves nothing and loads
   * nothing; `signatureId` (null for a new one) lets the signature's own images show.
   */
  previewHtmlSignature: (signatureId: SignatureId | null, source: string, scheme: MailScheme): Promise<HtmlSignaturePreview> =>
    call(() => stage10Commands.previewHtmlSignature(signatureId, source, scheme)),
  /**
   * Stage 28: creates or changes an HTML signature (also turns an editor signature into one).
   * `embedRemoteImages`: fetch its images from the network once and embed them; otherwise they
   * are removed. `signature_too_large`, `signature_image_refused`.
   */
  saveHtmlSignature: (signature: HtmlSignatureInput): Promise<SavedHtmlSignature> =>
    call(() => stage10Commands.saveHtmlSignature(signature)),
  /** Stage 28: the system dialog for an `.html`/`.htm` file (in Rust); its text, null when cancelled. */
  pickSignatureHtmlFile: (): Promise<string | null> => call(() => stage10Commands.pickSignatureHtmlFile()),
  /**
   * Stage 28: an `.html`/`.htm` file dropped on the HTML signature editor, handed over as bytes
   * (decision 0082); the core reads it as text like a picked one. Nothing is saved.
   */
  readDroppedSignatureHtml: async (file: File): Promise<string> => {
    const [upload] = await uploadFiles([file]);
    if (upload === undefined) throw unreadable(file);
    return call(() => stage10Commands.readUploadedSignatureHtml(upload));
  },
  /** Stage 28: a stored signature (either kind) as the message shows it, for the composer's frame. */
  renderSignature: (signatureId: SignatureId, scheme: MailScheme): Promise<RenderedSignature> =>
    call(() => stage10Commands.renderSignature(signatureId, scheme)),
  listTemplates: (): Promise<TemplateInfo[]> => call(() => stage10Commands.listTemplates()),
  saveTemplate: (template: TemplateInput): Promise<SavedTemplate> => call(() => stage10Commands.saveTemplate(template)),
  deleteTemplate: (templateId: TemplateId): Promise<void> => done(call(() => stage10Commands.deleteTemplate(templateId))),
  /** Fills the placeholders for this draft (first To recipient, the draft's identity); the draft is unchanged. */
  fillTemplate: (templateId: TemplateId, draftId: DraftId, language: QuoteLanguage): Promise<FilledTemplateInfo> =>
    call(() => stage10Commands.fillTemplate(templateId, draftId, language)),
};

/** Stage 10: the local contact directory (ranked by frequency and recency). */
export const contactsIpc = {
  /**
   * `limit` 1..`MAX_CONTACT_PAGE`; `cursor` from the previous page. Stage 17: `filter`
   * `people` leaves out list and system addresses.
   */
  listContacts: (query: string | null, cursor: string | null, limit: number, filter: ContactFilter = "people"): Promise<ContactPage> =>
    call(() => stage17Commands.listContacts(query, cursor, limit, filter)),
  getContact: (email: string): Promise<ContactEntry> => call(() => stage10Commands.getContact(email)),
  /** `null` = back to the name seen most in mail. */
  setContactName: (email: string, name: string | null): Promise<ContactEntry> =>
    call(() => stage10Commands.setContactName(email, name)),
  listContactDuplicates: (): Promise<ContactDuplicate[]> => call(() => stage10Commands.listContactDuplicates()),
  /** Never suggested again on this device. */
  dismissContactDuplicate: (contacts: string[]): Promise<void> =>
    done(call(() => stage10Commands.dismissContactDuplicate(contacts))),
  /** Only after the user confirmed in a dialog (`confirmed: true`), else `confirmation_required`. */
  mergeContacts: (request: ContactMergeRequest): Promise<ContactEntry> => call(() => stage10Commands.mergeContacts(request)),
  separateContact: (email: string): Promise<ContactEntry> => call(() => stage10Commands.separateContact(email)),
  // Stage 17 (decision 0050): the contacts view.
  /** `null` or empty text removes the note. */
  setContactNote: (email: string, note: string | null): Promise<ContactEntry> =>
    call(() => stage17Commands.setContactNote(email, note)),
  /** Newest first; `limit` 1..50. */
  listContactMessages: (email: string, limit: number): Promise<ContactMessages> =>
    call(() => stage17Commands.listContactMessages(email, limit)),
  markContactSpam: (email: string): Promise<SpamMark> => call(() => stage17Commands.markContactSpam(email)),
  moveContactMailToJunk: (email: string): Promise<SpamMove> => call(() => stage17Commands.moveContactMailToJunk(email)),
  undoContactSpam: (email: string, undo: SpamUndo): Promise<SpamUndone> => call(() => stage17Commands.undoContactSpam(email, undo)),
};

// ---- Stage 17 (decision 0050): the contacts view ----
import {
  commands as stage17Commands,
  type ContactFilter,
  type ContactKind,
  type ContactMessages,
  type SpamMailCount,
  type SpamMark,
  type SpamMove,
  type SpamUndo,
  type SpamUndone,
} from "../generated/bindings";

export type {
  ContactFilter,
  ContactKind,
  ContactMessages,
  SpamMailCount,
  SpamMark,
  SpamMove,
  SpamUndo,
  SpamUndone,
};

// ---- Stage 13 (AI in the app: settings, consent, request log, panel, writing help, open replies) ----
import {
  commands as aiCommands,
  type AiAccountCloud,
  type AiAnswer,
  type AiAvailability,
  type AiClaim,
  type AiConnectionTest,
  type AiDeadline,
  type AiFunction,
  type AiFunctionChoice,
  type AiKeyChange,
  type AiLocality,
  type AiModel,
  type AiPreset,
  type AiProfileInfo,
  type AiProfileInput,
  type AiProviderKind,
  type AiReplySuggestion,
  type AiRequestEntry,
  type AiRequestId,
  type AiRequestOutcome,
  type AiRequestPage,
  type AiRequestPhase,
  type AiSettingsInfo,
  type AiSummary,
  type AiTargetLanguage,
  type AiTone,
  type AiTransfer,
  type AiTransferInput,
  type AiTrimming,
  type AiWritingResult,
  type AiWritingTask,
  type OpenReplyHint,
  type OpenReplyKind,
  type OpenReplySettings,
} from "../generated/bindings";

export type {
  AiAccountCloud,
  AiAnswer,
  AiAvailability,
  AiClaim,
  AiConnectionTest,
  AiDeadline,
  AiFunction,
  AiFunctionChoice,
  AiKeyChange,
  AiLocality,
  AiModel,
  AiPreset,
  AiProfileInfo,
  AiProfileInput,
  AiProviderKind,
  AiReplySuggestion,
  AiRequestEntry,
  AiRequestId,
  AiRequestOutcome,
  AiRequestPage,
  AiRequestPhase,
  AiSettingsInfo,
  AiSummary,
  AiTargetLanguage,
  AiTone,
  AiTransfer,
  AiTransferInput,
  AiTrimming,
  AiWritingResult,
  AiWritingTask,
  OpenReplyHint,
  OpenReplyKind,
  OpenReplySettings,
};

/** Stage 13 limits of the core that the bindings do not export (IPC contract). */
export const AI_LIMITS = {
  /** `aiWritingHelp`: characters of the passage. */
  passageChars: 12_000,
  /** `aiAsk`: characters of the question. */
  questionChars: 1_000,
  /** `saveAiProfile`: characters of the name. */
  profileNameChars: 100,
  /** `setOpenReplySettings`: days. */
  openReplyDays: { min: 1, max: 30 },
  /** `listAiRequests`: entries per page. */
  requestPage: 500,
  /** The request log keeps this many days and entries. */
  logRetentionDays: 30,
  logMaxEntries: 10_000,
} as const;

/**
 * Stage 13: the optional built-in AI. Off until the user turns it on; while off every function
 * (also the model list and the connection test) fails with `ai_off` before anything leaves the
 * device. A key only ever goes UI → core (`AiKeyChange.set`); no answer contains one.
 */
export const aiIpc = {
  getSettings: (): Promise<AiSettingsInfo> => call(() => aiCommands.getAiSettings()),
  /** Which functions are usable now; the AI panel is hidden without any. */
  getAvailability: (): Promise<AiAvailability> => call(() => aiCommands.getAiAvailability()),
  /** Off also cancels running requests. */
  setEnabled: (enabled: boolean): Promise<AiSettingsInfo> => call(() => aiCommands.setAiEnabled(enabled)),
  saveProfile: (profile: AiProfileInput): Promise<AiSettingsInfo> => call(() => aiCommands.saveAiProfile(profile)),
  /** Functions using it become off; its key leaves the keychain. */
  deleteProfile: (profileId: string): Promise<AiSettingsInfo> => call(() => aiCommands.deleteAiProfile(profileId)),
  /** `null` turns the function off. */
  setFunction: (aiFunction: AiFunction, profileId: string | null): Promise<AiSettingsInfo> =>
    call(() => aiCommands.setAiFunction(aiFunction, profileId)),
  /** Whether cloud providers may see this account's mail (every account starts without). */
  setAccountCloud: (accountId: AccountId, allowed: boolean): Promise<AiSettingsInfo> =>
    call(() => aiCommands.setAiAccountCloud(accountId, allowed)),
  /** Only after the user read the explanation and agreed (or withdrew it). */
  setConsent: (profileId: string, granted: boolean): Promise<AiSettingsInfo> =>
    call(() => aiCommands.setAiConsent(profileId, granted)),
  /** The open-reply hints work without AI. */
  setOpenReplySettings: (settings: OpenReplySettings): Promise<AiSettingsInfo> =>
    call(() => aiCommands.setOpenReplySettings(settings)),
  /** Needs AI on; sends the key to the provider, no mail. */
  listModels: (profileId: string): Promise<AiModel[]> => call(() => aiCommands.listAiModels(profileId)),
  testConnection: (profileId: string): Promise<AiConnectionTest> => call(() => aiCommands.testAiConnection(profileId)),
  /** The request log (metadata only), newest first. `limit` 1..`AI_LIMITS.requestPage`. */
  listRequests: (before: AiRequestId | null, limit: number): Promise<AiRequestPage> =>
    call(() => aiCommands.listAiRequests(before, limit)),
  /** `false`: nothing was running under this id. The running call then rejects with `ai_cancelled`. */
  cancelRequest: (requestId: string): Promise<boolean> => infallible(() => aiCommands.cancelAiRequest(requestId)),
  summarizeThread: (requestId: string, messageId: MessageId): Promise<AiSummary> =>
    call(() => aiCommands.aiSummarizeThread(requestId, messageId)),
  suggestReply: (requestId: string, messageId: MessageId): Promise<AiReplySuggestion> =>
    call(() => aiCommands.aiSuggestReply(requestId, messageId)),
  /** A normal stage 5 reply draft with this text, kept open. No AI call. */
  openReplyDraft: (messageId: MessageId, text: string): Promise<Draft> =>
    call(() => aiCommands.aiOpenReplyDraft(messageId, text)),
  /** A preview; nothing in the draft changes until the UI applies it. */
  writingHelp: (requestId: string, passage: string, task: AiWritingTask): Promise<AiWritingResult> =>
    call(() => aiCommands.aiWritingHelp(requestId, passage, task)),
  /** `accountIds` null: every account (the unified view). */
  ask: (requestId: string, question: string, accountIds: AccountId[] | null): Promise<AiAnswer> =>
    call(() => aiCommands.aiAsk(requestId, question, accountIds)),
  /**
   * Decision 0028: what the function would send for this input, prepared like the request but
   * never sent (no consent needed, no event, no log entry). The consent step shows it.
   */
  prepareTransfer: (input: AiTransferInput): Promise<AiTransfer> => call(() => aiCommands.aiPrepareTransfer(input)),
  /** Newest first, at most 50; empty while the hints are off. */
  listOpenReplyHints: (): Promise<OpenReplyHint[]> => call(() => aiCommands.listOpenReplyHints()),
  /** A dismissed hint never comes back. */
  dismissOpenReplyHint: (messageId: MessageId): Promise<void> =>
    done(call(() => aiCommands.dismissOpenReplyHint(messageId))),
};

// ---- Stage 7 gap: recent and saved searches ----
import {
  commands as savedSearchCommands,
  MAX_RECENT_SEARCHES,
  MAX_SAVED_SEARCH_NAME_CHARS,
  MAX_SAVED_SEARCHES,
  type RecentSearch,
  type SavedSearch,
  type SavedSearchId,
} from "../generated/bindings";

export { MAX_RECENT_SEARCHES, MAX_SAVED_SEARCH_NAME_CHARS, MAX_SAVED_SEARCHES };
export type { RecentSearch, SavedSearch, SavedSearchId };

/**
 * Stage 7: saved searches (synced between devices, shown as views of the sidebar; they search
 * all accounts, the query narrows with `account:` and `in:`) and the recent searches of this
 * device (newest first, at most `MAX_RECENT_SEARCHES`, not synced).
 */
export const savedSearchIpc = {
  /** In the order of the sidebar. */
  list: (): Promise<SavedSearch[]> => call(() => savedSearchCommands.listSavedSearches()),
  /** `saved_search_exists` (the name is taken, case-insensitive), `saved_search_limit`, `invalid_argument`. */
  save: (name: string, query: string): Promise<SavedSearch> => call(() => savedSearchCommands.saveSearch(name, query)),
  rename: (savedSearchId: SavedSearchId, name: string): Promise<SavedSearch> =>
    call(() => savedSearchCommands.renameSavedSearch(savedSearchId, name)),
  delete: (savedSearchId: SavedSearchId): Promise<void> =>
    done(call(() => savedSearchCommands.deleteSavedSearch(savedSearchId))),
  listRecent: (): Promise<RecentSearch[]> => call(() => savedSearchCommands.listRecentSearches()),
  /** Puts the query on top (the same query again moves up); answers with the new list. */
  addRecent: (query: string): Promise<RecentSearch[]> => call(() => savedSearchCommands.addRecentSearch(query)),
  clearRecent: (): Promise<void> => done(call(() => savedSearchCommands.clearRecentSearches())),
};

// ---- Stage 8 (decision 0025): UI preferences, window layouts, message and composer windows ----
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  commands as stage8Commands,
  DEFAULT_LIST_HEIGHT,
  DEFAULT_LIST_WIDTH,
  DEFAULT_SIDEBAR_WIDTH,
  DEFAULT_TEXT_SIZE,
  MAX_LIST_HEIGHT,
  MAX_LIST_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_LIST_HEIGHT,
  MIN_LIST_WIDTH,
  MIN_SIDEBAR_WIDTH,
  MAX_COMMAND_ID_CHARS,
  MAX_RECENT_COMMAND_CHARS,
  MAX_RECENT_COMMANDS,
  MAX_SHORTCUT_KEY_CHARS,
  MAX_SHORTCUT_OVERRIDES,
  MAX_SHORTCUTS_PER_COMMAND,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
  type Density as CoreDensity,
  type PlatformShortcuts,
  type ReadingPanePosition as CoreReadingPanePosition,
  type Shortcut as CoreShortcut,
  type ShortcutOverride,
  type UiPreferences,
  type WindowLayout as CoreWindowLayout,
} from "../generated/bindings";
// Stage 13 (decision 0028): the AI panel's state is a UI preference of this device.
import type { AiPanelState } from "../generated/bindings";
// Stage 17: the column's views (order, shown or hidden), synced like the text size.
import { MAX_COLUMN_VIEWS, type ColumnView } from "../generated/bindings";
// Stage 23 (decision 0085): the sidebar's opened and closed parts, on this device.
import { MAX_SIDEBAR_FOLDS, type SidebarFold } from "../generated/bindings";
// Stage 24 (decision 0090): what swiping a list row left and right does, synced.
import type { SwipeAction, SwipeActions } from "../generated/bindings";

export {
  DEFAULT_LIST_HEIGHT,
  DEFAULT_LIST_WIDTH,
  DEFAULT_SIDEBAR_WIDTH,
  DEFAULT_TEXT_SIZE,
  MAX_COLUMN_VIEWS,
  MAX_SIDEBAR_FOLDS,
  MAX_LIST_HEIGHT,
  MAX_LIST_WIDTH,
  MAX_SIDEBAR_WIDTH,
  MIN_LIST_HEIGHT,
  MIN_LIST_WIDTH,
  MIN_SIDEBAR_WIDTH,
  MAX_COMMAND_ID_CHARS,
  MAX_RECENT_COMMAND_CHARS,
  MAX_RECENT_COMMANDS,
  MAX_SHORTCUT_KEY_CHARS,
  MAX_SHORTCUT_OVERRIDES,
  MAX_SHORTCUTS_PER_COMMAND,
  MAX_TEXT_SIZE,
  MIN_TEXT_SIZE,
};

export type {
  AiPanelState,
  ColumnView,
  SidebarFold,
  CoreDensity,
  CoreReadingPanePosition,
  CoreShortcut,
  CoreWindowLayout,
  PlatformShortcuts,
  ShortcutOverride,
  SwipeAction,
  SwipeActions,
  UiPreferences,
};

/**
 * Stage 8: what the UI used to keep in the web view's storage. Shortcut changes and the text
 * size are synced between devices; the recent palette commands and the layouts stay on the
 * device. The layout belongs to the calling window (the shell knows which one asks).
 */
export const uiIpc = {
  getUiPreferences: (): Promise<UiPreferences> => call(() => stage8Commands.getUiPreferences()),
  /** Always the whole object; the answer is what is stored (each platform's list sorted by command). */
  setUiPreferences: (preferences: UiPreferences): Promise<UiPreferences> =>
    call(() => stage8Commands.setUiPreferences(preferences)),
  getWindowLayout: (): Promise<CoreWindowLayout> => call(() => stage8Commands.getWindowLayout()),
  setWindowLayout: (layout: CoreWindowLayout): Promise<CoreWindowLayout> =>
    call(() => stage8Commands.setWindowLayout(layout)),
  /** One message in a window of its own; an open one comes to the front. `not_found` opens nothing. */
  openMessageWindow: (accountId: AccountId, messageId: MessageId): Promise<void> =>
    done(call(() => stage8Commands.openMessageWindow(accountId, messageId))),
  /** The composer of one draft in a window of its own; an open one comes to the front. */
  openComposerWindow: (draftId: DraftId): Promise<void> => done(call(() => stage8Commands.openComposerWindow(draftId))),
  /**
   * Closes this window (a message or composer window whose work is done). Rejects when the shell
   * does not allow it; the window then says it can be closed.
   */
  closeThisWindow: async (): Promise<void> => {
    try {
      await getCurrentWindow().close();
    } catch (e) {
      throw toCoreError(e);
    }
  },
};

// ---- Stage 9 and 13 gaps (decision 0027): `.eml` files, messages by id ----
import {
  commands as emlCommands,
  MAX_EML_FILE_BYTES,
  MAX_MESSAGES_BY_IDS,
  type EmlFile,
  type EmlFileId,
  type EmlMessageView,
  type OpenEmlFileResult,
} from "../generated/bindings";

export { MAX_EML_FILE_BYTES, MAX_MESSAGES_BY_IDS };
export type { EmlFile, EmlFileId, EmlMessageView, OpenEmlFileResult };

/**
 * Stage 9: `.eml` files shown read-only in a window of their own, outside every account. The
 * core reads and checks the file (the UI never sees a path) and renders it through the reading
 * pipeline: sanitised HTML for the sandboxed frame, external content blocked, links checked by
 * the core, attachments saved or opened by the core.
 */
export const emlIpc = {
  /** The system's open dialog; the file opens in its own window. `eml_too_large`, `eml_invalid`, `eml_unreadable`. */
  openFile: (): Promise<OpenEmlFileResult> => call(() => emlCommands.openEmlFile()),
  /** The view of this window's file; the error it was refused with; `not_found` once it was closed. */
  getMessage: (fileId: EmlFileId, format: BodyFormat, scheme: MailScheme = "light"): Promise<EmlMessageView> =>
    call(() => emlCommands.getEmlMessage(fileId, format, scheme)),
  /** The HTML again with its external images, loaded by the core for this rendering only. */
  loadRemoteContent: (fileId: EmlFileId, scheme: MailScheme = "light"): Promise<EmlMessageView> =>
    call(() => emlCommands.loadEmlRemoteContent(fileId, scheme)),
  saveAttachment: (fileId: EmlFileId, index: number): Promise<SaveAttachmentResult> =>
    call(() => emlCommands.saveEmlAttachment(fileId, index)),
  openAttachment: (fileId: EmlFileId, index: number, confirmedExecutable: boolean): Promise<OpenAttachmentResult> =>
    call(() => emlCommands.openEmlAttachment(fileId, index, confirmedExecutable)),
  /**
   * Stage 13: list rows of these messages in the order asked (unknown ones left out), to name and
   * open the sources of an AI answer. At most `MAX_MESSAGES_BY_IDS` ids.
   */
  getMessagesByIds: (messageIds: MessageId[]): Promise<MessageListItem[]> =>
    call(() => emlCommands.getMessagesByIds(messageIds)),
};

// ---- Stage 14, block A (decision 0034): Gmail labels ----
import { commands as gmailCommands } from "../generated/bindings";

export const gmailIpc = {
  /** The Gmail labels of a message (system labels as `\Inbox`, `\Important`, …); null off Gmail. */
  getMessageLabels: (messageId: MessageId): Promise<string[] | null> =>
    call(() => gmailCommands.getMessageLabels(messageId)),
  /**
   * Adds (`add`) or removes one label through the outbox; the core picks the folder it is sent
   * from. `requestId` is a fresh UUID per user action. `unsupported_server` off Gmail.
   */
  setMessageLabel: (messageId: MessageId, label: string, add: boolean, requestId: string): Promise<ActionResult> =>
    call(() => gmailCommands.setMessageLabel(messageId, label, add, requestId)),
};

// ---- Stage 16 (decision 0033): feature parity ----
import {
  commands as parityCommands,
  type ArchiveAfterSend,
  type BlockedSender,
  type DraftSendOptions,
  type NotificationSound,
  type NotificationSoundChoices,
  type ReadReceiptAnswer,
  type ReadReceiptInfo,
  type ReadReceiptPolicy,
  type ReadReceiptRequest,
  type ReceiptDisposition,
  type ReceivedReadReceipt,
  type SoundPlatform,
  type DropResult,
  type TransferMode,
  type UnreadFirstCursor,
  type UnreadFirstPage,
  type UnreadPhase,
} from "../generated/bindings";

export type {
  ArchiveAfterSend,
  BlockedSender,
  DraftSendOptions,
  NotificationSound,
  NotificationSoundChoices,
  ReadReceiptAnswer,
  ReadReceiptInfo,
  ReadReceiptPolicy,
  ReadReceiptRequest,
  ReceiptDisposition,
  ReceivedReadReceipt,
  SoundPlatform,
  DropResult,
  TransferMode,
  UnreadFirstCursor,
  UnreadFirstPage,
  UnreadPhase,
};

/** Stage 16 limits of the IPC contract that the bindings do not export. */
export const PARITY_LIMITS = {
  /** `setReadingList`: messages per call. */
  readingListIds: 10_000,
  /** `listUnreadFirst`: page size. */
  unreadFirstPage: 500,
  /** `setUnreadFirstView`: length of a view key. */
  unreadFirstViewChars: 200,
  /** `setMailboxFavorite`: favourites over all accounts. */
  favorites: 200,
  /** `transferMessages`: messages per call. */
  transferMessages: 500,
  /** Stage 22: `dropMessages`: messages per call. */
  dropMessages: 500,
} as const;

/** Stage 22 (decision 0078): the longest name of an account in the lists, in characters. */
export const ACCOUNT_NAME_MAX_CHARS = 100;

/**
 * Stage 16: the reading list, unread views, favourite folders and folder colours, moving and
 * copying between accounts, blocked senders, send options of a draft, read receipts (RFC 8098)
 * and the notification sounds of this system.
 */
export const parityIpc = {
  /** Local only (never a keyword on the server). `invalid_argument` for a message without Message-ID. */
  setReadingList: (messageIds: MessageId[], on: boolean): Promise<void> =>
    done(call(() => parityCommands.setReadingList(messageIds, on))),
  /** Most recently added first, at most 1,000. */
  listReadingList: (scope: MarkScope): Promise<MessageListItem[]> => call(() => parityCommands.listReadingList(scope)),
  /** Unread rows first, then read ones; pass `nextCursor` back unchanged. */
  listUnreadFirst: (scope: InboxScope, cursor: UnreadFirstCursor | null, limit: number): Promise<UnreadFirstPage> =>
    call(() => parityCommands.listUnreadFirst(scope, cursor, limit)),
  /** The view keys with "Unread first" on (device setting). */
  getUnreadFirstViews: (): Promise<string[]> => call(() => parityCommands.getUnreadFirstViews()),
  setUnreadFirstView: (view: string, enabled: boolean): Promise<string[]> =>
    call(() => parityCommands.setUnreadFirstView(view, enabled)),
  /** New favourites go to the end. Emits `mailboxesChanged`. */
  setMailboxFavorite: (mailboxId: MailboxId, favorite: boolean): Promise<void> =>
    done(call(() => parityCommands.setMailboxFavorite(mailboxId, favorite))),
  /** A colour of the account palette, or none. Always shown with the folder's name. */
  setMailboxColor: (mailboxId: MailboxId, color: AccountColor | null): Promise<void> =>
    done(call(() => parityCommands.setMailboxColor(mailboxId, color))),
  /** The given favourites first in this order, the rest after them; answers all favourites. */
  reorderFavoriteMailboxes: (mailboxIds: MailboxId[]): Promise<Mailbox[]> =>
    call(() => parityCommands.reorderFavoriteMailboxes(mailboxIds)),
  /** Favourites of every account, in their order. */
  listFavoriteMailboxes: (): Promise<Mailbox[]> => call(() => parityCommands.listFavoriteMailboxes()),
  /**
   * Copy or move into a folder of another account (APPEND in the target, the source removed only
   * after the copy is confirmed); stage 21 (decision 0064): also a copy into another folder of the
   * message's own account. `read_only` unless the target (and for a move the source) may write.
   * `requestId` is a fresh UUID per user action.
   */
  transferMessages: (messages: MessageRef[], targetMailboxId: MailboxId, mode: TransferMode, requestId: string): Promise<ActionResult> =>
    call(() => parityCommands.transferMessages(messages, targetMailboxId, mode, requestId)),
  /**
   * Stage 22 (decision 0081): rows dragged from any list and dropped on a folder: those of the
   * folder's account move there, those of other accounts are transferred (copy first, the source
   * removed once the copy arrived), those already there stay; `copy` copies all of them.
   * `read_only` (naming the account) unless the target and, moving, every source may write.
   * `requestId` is a fresh UUID per drop (at most 60 characters).
   */
  dropMessages: (messages: MessageRef[], targetMailboxId: MailboxId, mode: TransferMode, requestId: string): Promise<DropResult> =>
    call(() => parityCommands.dropMessages(messages, targetMailboxId, mode, requestId)),
  /** A bare address; answers every blocked sender, sorted. */
  blockSender: (address: string): Promise<BlockedSender[]> => call(() => parityCommands.blockSender(address)),
  unblockSender: (address: string): Promise<BlockedSender[]> => call(() => parityCommands.unblockSender(address)),
  listBlockedSenders: (): Promise<BlockedSender[]> => call(() => parityCommands.listBlockedSenders()),
  /** "Send and archive" and "Request read receipt" of one draft. `send_in_progress` while frozen. */
  setDraftSendOptions: (draftId: DraftId, options: DraftSendOptions): Promise<Draft> =>
    call(() => parityCommands.setDraftSendOptions(draftId, options)),
  /** Read receipts of a shown message (call after its body is shown). */
  getReadReceipt: (messageId: MessageId): Promise<ReadReceiptInfo> => call(() => parityCommands.getReadReceipt(messageId)),
  /** The user's explicit "Send receipt": the only way a receipt is ever sent. */
  sendReadReceipt: (messageId: MessageId, language: QuoteLanguage, requestId: string): Promise<OutgoingMail> =>
    call(() => parityCommands.sendReadReceipt(messageId, language, requestId)),
  /** The user's "Don't send": nothing is sent. */
  declineReadReceipt: (messageId: MessageId, requestId: string): Promise<ReadReceiptInfo> =>
    call(() => parityCommands.declineReadReceipt(messageId, requestId)),
  /** The sounds this system offers (`Default` first); never fails. */
  getNotificationSoundChoices: (): Promise<NotificationSoundChoices> =>
    infallible(() => parityCommands.getNotificationSoundChoices()),
};

// ---- Stage 16 (decision 0036): attachment previews, "Save all", pinned attachments, accent ----
import {
  commands as attachmentCommands,
  MAX_PINNED_ATTACHMENTS,
  MAX_PREVIEW_INPUT_BYTES,
  MAX_PREVIEW_PDF_PAGES,
  MAX_PREVIEW_TEXT_BYTES,
  type AccentTheme,
  type AttachmentPreview,
  type PinnedAttachment,
  type PreviewKind,
  type SaveAllAttachmentsResult,
} from "../generated/bindings";

export { MAX_PINNED_ATTACHMENTS, MAX_PREVIEW_INPUT_BYTES, MAX_PREVIEW_PDF_PAGES, MAX_PREVIEW_TEXT_BYTES };
export type { AccentTheme, AttachmentPreview, PinnedAttachment, PreviewKind, SaveAllAttachmentsResult };

/**
 * Stage 16: what the core decodes of an attachment for the preview (images and PDF pages as
 * `data:` URIs it encoded itself, text as text; nothing of the attachment runs), every
 * attachment into one folder, pins on attachments of stored messages, and the count of mail
 * that blocked senders leave out of an inbox list.
 */
export const attachmentIpc = {
  /**
   * Page `page` (0-based) of a PDF, or the image or text. `preview_unsupported`,
   * `preview_too_large`, `preview_damaged` when there is nothing to show.
   */
  previewAttachment: (messageId: MessageId, index: number, page: number): Promise<AttachmentPreview> =>
    call(() => attachmentCommands.previewAttachment(messageId, index, page)),
  previewEmlAttachment: (fileId: EmlFileId, index: number, page: number): Promise<AttachmentPreview> =>
    call(() => attachmentCommands.previewEmlAttachment(fileId, index, page)),
  /** The core shows the system's folder dialog; taken names get a number, nothing is replaced. */
  saveAllAttachments: (messageId: MessageId): Promise<SaveAllAttachmentsResult> =>
    call(() => attachmentCommands.saveAllAttachments(messageId)),
  saveAllEmlAttachments: (fileId: EmlFileId): Promise<SaveAllAttachmentsResult> =>
    call(() => attachmentCommands.saveAllEmlAttachments(fileId)),
  /** Local only, synced; emits `inboxChanged`. */
  setAttachmentPinned: (messageId: MessageId, index: number, pinned: boolean): Promise<void> =>
    done(call(() => attachmentCommands.setAttachmentPinned(messageId, index, pinned))),
  /** The pinned attachment indexes of one message. */
  getAttachmentPins: (messageId: MessageId): Promise<number[]> => call(() => attachmentCommands.getAttachmentPins(messageId)),
  /** "Pinned attachments" of the scope, the newest pin first (at most `MAX_PINNED_ATTACHMENTS`). */
  listPinnedAttachments: (scope: MarkScope): Promise<PinnedAttachment[]> =>
    call(() => attachmentCommands.listPinnedAttachments(scope)),
  /** Messages of blocked senders that the inbox lists of the scope leave out. */
  countBlockedHidden: (scope: InboxScope): Promise<number> => call(() => attachmentCommands.countBlockedHidden(scope)),
};

// ---- Stage 15 (decision 0037): in-app updates, opt-in ----
import {
  commands as updateCommands,
  type AvailableUpdate,
  type UpdateInfo,
  type UpdateStatus,
} from "../generated/bindings";

export type { AvailableUpdate, UpdateInfo, UpdateStatus };

/**
 * In-app updates. The core asks the update server only with the user's consent (the switch) or
 * after "Check now", and downloads or installs only on a click. A failed step shows up in
 * `status` (`failed`); these calls reject only when a step cannot start (`update_not_ready`).
 */
export const updateIpc = {
  getInfo: (): Promise<UpdateInfo> => call(() => updateCommands.getUpdateInfo()),
  /** The switch "Check automatically"; either value also answers the one-time question. */
  setAutoCheck: (enabled: boolean): Promise<UpdateInfo> => call(() => updateCommands.setUpdateAutoCheck(enabled)),
  /** Asks the update server now, whatever the switch says. */
  checkNow: (): Promise<UpdateInfo> => call(() => updateCommands.checkForUpdates()),
  /** Starts the download; progress and the outcome come as `updateStatusChanged`. */
  download: (): Promise<UpdateInfo> => call(() => updateCommands.downloadUpdate()),
  /** "Restart to install": the app closes, updates itself and starts again. */
  install: (): Promise<UpdateInfo> => call(() => updateCommands.installUpdate()),
};

// ---- Stage 15: "Export diagnostics…" ----
import { commands as diagnosticsCommands, type DiagnosticsExportResult } from "../generated/bindings";

export type { DiagnosticsExportResult };

/**
 * "Export diagnostics…": the core shows the system's save dialog and writes a plain-text file
 * with versions, counts, states and the redacted end of the logs, never secrets or mail content.
 */
export const diagnosticsIpc = {
  /** `locale` is the web view's language (`navigator.language`), reported as the system's. */
  export: (locale: string): Promise<DiagnosticsExportResult> =>
    call(() => diagnosticsCommands.exportDiagnostics(locale)),
};

// ---- Decision 0039: the sorted inbox as conversations ----
import {
  commands as conversationCommands,
  type ConversationIntent,
  type ConversationSummary,
  type InboxCursor as ConversationInboxCursor,
  type InboxFilter as ConversationInboxFilter,
  type InboxPage as ConversationInboxPage,
  type InboxScope as ConversationInboxScope,
  type MessageRef as ConversationRowRef,
  type UnreadFirstCursor as ConversationUnreadFirstCursor,
  type UnreadFirstThreadPage,
} from "../generated/bindings";

export type { ConversationIntent, ConversationSummary, UnreadFirstThreadPage };

/**
 * Conversation view (decision 0039): the sorted inbox, its filtered lists and "unread first" with
 * one row per conversation, and which messages an action on conversation rows touches.
 */
export const conversationIpc = {
  /** Like `listInbox`; every message of rows and top stands for its conversation (`conversations`). */
  listInbox: (scope: ConversationInboxScope, cursor: ConversationInboxCursor | null, limit: number): Promise<ConversationInboxPage> =>
    call(() => conversationCommands.listInboxConversations(scope, cursor, limit)),
  /** A category, the important senders or unread only, as conversations. */
  listInboxFiltered: (
    scope: ConversationInboxScope,
    filter: ConversationInboxFilter,
    cursor: ListCursor | null,
    limit: number,
  ): Promise<ThreadPage> => call(() => conversationCommands.listInboxConversationsFiltered(scope, filter, cursor, limit)),
  /** "Unread first" as conversations. */
  listUnreadFirst: (
    scope: ConversationInboxScope,
    cursor: ConversationUnreadFirstCursor | null,
    limit: number,
  ): Promise<UnreadFirstThreadPage> => call(() => conversationCommands.listUnreadFirstConversations(scope, cursor, limit)),
  /** The messages an action on these rows touches (each row: its message and listed mailbox). */
  targets: (rows: ConversationRowRef[], intent: ConversationIntent): Promise<MessageListItem[]> =>
    call(() => conversationCommands.conversationTargets(rows, intent)),
};

// ---- Stage 15 (decision 0044): the guided first start ----
import {
  commands as firstStartCommands,
  type FirstStart,
  type FirstStartEnd,
  type FirstStartOutcome,
} from "../generated/bindings";

export type { FirstStart, FirstStartEnd, FirstStartOutcome };

/**
 * The guided first start (welcome, account, appearance, optional extras, done). The core says
 * whether the main window shows it and remembers that it ended; the steps use the usual commands.
 */
export const firstStartIpc = {
  /** Show it: never ended and no account yet (an installation with an account counts as done). */
  get: (): Promise<FirstStart> => call(() => firstStartCommands.getFirstStart()),
  /** "Skip setup" or the last step; it does not show again on this device. */
  finish: (end: FirstStartEnd): Promise<FirstStart> => call(() => firstStartCommands.finishFirstStart(end)),
};

// ---- Stage 14 (decision 0042): sign-in with Microsoft and Google ----
import {
  commands as oauthCommands,
  type OAuthAvailability,
  type OAuthPageTexts,
  type OAuthProvider,
} from "../generated/bindings";

export type { OAuthAvailability, OAuthPageTexts, OAuthProvider };

/**
 * Accounts that sign in with their provider's login page instead of a password. The core opens
 * the system browser and waits for it (up to five minutes); the WebView never shows the page.
 */
export const oauthIpc = {
  /** Which providers this build can sign in with (a client ID was configured at build time). */
  availability: (): Promise<OAuthAvailability> => infallible(() => oauthCommands.getOauthAvailability()),
  /** Browser step, IMAP check with the token, then the account is stored read-only. */
  addAccount: (settings: AccountSettings, provider: OAuthProvider, texts: OAuthPageTexts): Promise<Account> =>
    call(() => oauthCommands.addOauthAccount(settings, provider, texts)),
  /** For an account whose permission ended or that came from another device. */
  signInAgain: (accountId: AccountId, texts: OAuthPageTexts): Promise<void> =>
    done(call(() => oauthCommands.signInAgain(accountId, texts))),
  /** Ends the wait for the browser; the running command fails with `oauth_cancelled`. */
  cancel: (): Promise<boolean> => infallible(() => oauthCommands.cancelOauthSignIn()),
};

// ---- Stage 14 (decision 0041): JMAP ----
export type { Protocol } from "../generated/bindings";
/** Stage 14: a password, or an API token for a JMAP server (sent as a bearer token). */
export type { CredentialKind } from "../generated/bindings";

// ---- Stage 20: attachment reminder, reminders without a reply, attachments view, trackers, quota ----
/** Decision 0058: the trackers the core blocked in one rendering of a mail. */
export type { TrackerSummary } from "../generated/bindings";

// ---- Stage 21 (decision 0066): mails in the dark theme ----
/** The theme a mail is shown on; how the core showed its colours; the setting for dark mails. */
export type { DarkMails, MailColors, MailScheme } from "../generated/bindings";
import type { MailScheme } from "../generated/bindings";
import {
  commands as reminderCommands,
  type FollowUpChoice,
  type FollowUpMark,
  type FollowUpResult,
  type FollowUpTimes,
} from "../generated/bindings";

/** Decision 0059: "Remind me if no reply by …". */
export type { FollowUpChoice, FollowUpMark, FollowUpResult, FollowUpTimes };

/** Stage 20: the attachment reminder and reminders when no reply comes (decision 0058). */
export const reminderIpc = {
  /**
   * Asked before the composer sends or schedules: the word of the user's own text that speaks of
   * an attachment while the draft has none, else null (also with the setting off).
   */
  checkAttachmentReminder: (draftId: DraftId): Promise<string | null> => call(() => reminderCommands.checkAttachmentReminder(draftId)),
  /** The times the reminder menu offers now (tomorrow, in three days, next week). */
  getFollowUpTimes: (): Promise<FollowUpTimes> => infallible(() => reminderCommands.getFollowUpTimes()),
  /** Local only, synced; emits `inboxChanged`. Messages that already have a reply keep none. */
  setFollowUp: (messageIds: MessageId[], choice: FollowUpChoice): Promise<FollowUpResult> =>
    call(() => reminderCommands.setFollowUp(messageIds, choice)),
  clearFollowUp: (messageIds: MessageId[]): Promise<void> => done(call(() => reminderCommands.clearFollowUp(messageIds))),
  /** "Waiting for reply": the next due first, then the ones that came back (at most 1,000). */
  listFollowUps: (scope: MarkScope): Promise<MessageListItem[]> => call(() => reminderCommands.listFollowUps(scope)),
};

import {
  commands as attachmentsViewCommands,
  MAX_ATTACHMENT_PAGE,
  QUOTA_WARN_PERCENT,
  type AttachmentCursor,
  type AttachmentEntry,
  type AttachmentFilter,
  type AttachmentKind,
  type AttachmentPage,
  type MailboxQuota,
} from "../generated/bindings";

export { MAX_ATTACHMENT_PAGE, QUOTA_WARN_PERCENT };
/** Decision 0060: the attachments view across accounts, and how full a mailbox is. */
export type { AttachmentCursor, AttachmentEntry, AttachmentFilter, AttachmentKind, AttachmentPage, MailboxQuota };

/** Stage 20 (decision 0060): the attachments of stored mail across the accounts. */
export const attachmentsViewIpc = {
  /** Newest message first; open, save and preview with the reading pane's commands and `index`. */
  list: (filter: AttachmentFilter, cursor: AttachmentCursor | null, limit: number): Promise<AttachmentPage> =>
    call(() => attachmentsViewCommands.listAttachments(filter, cursor, limit)),
};

/** Stage 20 (decision 0060): how full an account's mailbox on the server is. */
export const quotaIpc = {
  /** Kept by the core for 15 minutes unless `refresh`; `unknown` when it cannot be asked now. */
  get: (accountId: AccountId, refresh: boolean): Promise<MailboxQuota> => call(() => attachmentsViewCommands.getAccountQuota(accountId, refresh)),
};

// ---- Stage 18 (decision 0051): the new-mail popup ----
import {
  commands as popupCommands,
  events as popupEvents,
  type NewMailAccount,
  type NewMailCard,
  type NewMailContent,
  type NewMailPopup,
  type NewMailStyle,
  type PopupAppearance,
} from "../generated/bindings";

export type { NewMailAccount, NewMailCard, NewMailContent, NewMailPopup, NewMailStyle, PopupAppearance };

/**
 * The popup's window may call these commands and nothing else (the shell refuses the rest). Each
 * change answers with the whole popup; `revision` orders answers and events.
 */
export const popupIpc = {
  /** The cards (at most three, newest first), how many more wait, and the app's appearance. */
  get: (): Promise<NewMailPopup> => call(() => popupCommands.getNewMailPopup()),
  /** The card goes; the main window comes to the front with the message in its inbox. */
  read: (messageId: MessageId): Promise<NewMailPopup> => call(() => popupCommands.readFromPopup(messageId)),
  /** The list's delete through the outbox into the trash; `read_only` for a read-only account. */
  delete: (messageId: MessageId): Promise<NewMailPopup> => call(() => popupCommands.deleteFromPopup(messageId)),
  /** Undoes the deletion of a card. */
  undo: (messageId: MessageId): Promise<NewMailPopup> => call(() => popupCommands.undoPopupDelete(messageId)),
  /** Closes one card, or every card (`null`, the popup hid itself). */
  dismiss: (messageId: MessageId | null): Promise<NewMailPopup> => call(() => popupCommands.dismissPopup(messageId)),
  /** "N more": everything closes, the main window shows the inbox. */
  openInbox: (): Promise<NewMailPopup> => call(() => popupCommands.openInboxFromPopup()),
  /** The page's height in CSS pixels: the window takes it at the bottom right of the screen. */
  fit: (height: number): Promise<void> => done(call(() => popupCommands.fitNewMailPopup(height))),
  /** Changes while the popup is open. Resolves once the listener is registered. */
  onChanged: async (handler: (popup: NewMailPopup) => void): Promise<Unsubscribe> => {
    try {
      return await popupEvents.newMailPopupChanged.listen((e) => {
        handler(e.payload);
      });
    } catch (e) {
      throw toCoreError(e);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Stage 19, task A (decisions 0061, 0062): sorting, the table and the quick filter.

import {
  commands as viewCommands,
  MAX_LIST_ORDERS,
  MAX_QUICK_FILTER_TEXT,
  MAX_TABLE_COLUMN_WIDTH,
  MIN_TABLE_COLUMN_WIDTH,
  type ListOrder,
  type ListPresentation,
  type ListTableSettings,
  type ListViewRequest,
  type QuickFilter,
  type SortKey,
  type TableColumn,
  type TableColumnId,
  type ViewCursor,
  type ViewMessagePage,
  type ViewOrder,
  type ViewThreadPage,
} from "../generated/bindings";

export type {
  ListOrder,
  ListPresentation,
  ListTableSettings,
  ListViewRequest,
  QuickFilter,
  SortKey,
  TableColumn,
  TableColumnId,
  ViewCursor,
  ViewMessagePage,
  ViewOrder,
  ViewThreadPage,
};

/** Limits of the list view contract. */
export const VIEW_LIMITS = {
  orders: MAX_LIST_ORDERS,
  filterText: MAX_QUICK_FILTER_TEXT,
  minColumnWidth: MIN_TABLE_COLUMN_WIDTH,
  maxColumnWidth: MAX_TABLE_COLUMN_WIDTH,
} as const;

/**
 * Stage 19: a view in another order than newest first or with the quick filter (pages with a
 * cursor to pass back unchanged), the match count, the tags of a view, the order per view and
 * the table presentation (device settings).
 */
export const viewIpc = {
  listMessages: (request: ListViewRequest, cursor: ViewCursor | null, limit: number): Promise<ViewMessagePage> =>
    call(() => viewCommands.listViewMessages(request, cursor, limit)),
  /** One row per conversation, at the place of its newest message that matches. */
  listConversations: (request: ListViewRequest, cursor: ViewCursor | null, limit: number): Promise<ViewThreadPage> =>
    call(() => viewCommands.listViewConversations(request, cursor, limit)),
  /** Messages of the view that match its quick filter. */
  count: (request: ListViewRequest): Promise<number> => call(() => viewCommands.countListView(request)),
  /** Keywords of the view's messages that are tags (not starting with `$`), sorted. */
  tags: (scope: InboxScope): Promise<string[]> => call(() => viewCommands.listViewTags(scope)),
  getOrders: (): Promise<ViewOrder[]> => call(() => viewCommands.getListOrders()),
  /** `null` or newest first removes the view's order; answers every view's order. */
  setOrder: (view: string, order: ListOrder | null): Promise<ViewOrder[]> => call(() => viewCommands.setListOrder(view, order)),
  getTable: (): Promise<ListTableSettings> => call(() => viewCommands.getListTable()),
  setTable: (settings: ListTableSettings): Promise<ListTableSettings> => call(() => viewCommands.setListTable(settings)),
};

// ---- Stage 19 (decision 0055): source, all headers, redirect ----
import {
  commands as stage19Commands,
  MAX_REDIRECT_RECIPIENTS,
  MAX_SOURCE_BYTES,
  type HeaderField,
  type MessageSource,
  type RedirectRequest,
} from "../generated/bindings";

export { MAX_REDIRECT_RECIPIENTS, MAX_SOURCE_BYTES };
export type { HeaderField, MessageSource, RedirectRequest };

/**
 * Stage 19: a message's source in a window of its own (plain text, never markup; at most
 * `MAX_SOURCE_BYTES`, the whole via "Save as .eml") and every header field for "all headers".
 */
export const sourceIpc = {
  /** The source window of the message; an open one comes to the front. `not_found` opens nothing. */
  openWindow: (accountId: AccountId, messageId: MessageId): Promise<void> =>
    done(call(() => stage19Commands.openSourceWindow(accountId, messageId))),
  getSource: (messageId: MessageId): Promise<MessageSource> => call(() => stage19Commands.getMessageSource(messageId)),
  getHeaders: (messageId: MessageId): Promise<HeaderField[]> => call(() => stage19Commands.getMessageHeaders(messageId)),
};

/**
 * Stage 19: redirecting a message unchanged with `Resent-*` fields. It goes through the outbox
 * like a send (undo delay, send notices, outbox view); only for accounts with writes on.
 */
export const redirectIpc = {
  /** `requestId` names one press: the same id twice queues once. */
  redirect: (request: RedirectRequest, requestId: string): Promise<OutgoingMail> =>
    call(() => stage19Commands.redirectMessage(request, requestId)),
  /** "Undo" within the delay, or dropping a failed one. `send_in_progress` once it started. */
  cancel: (operationId: OperationId): Promise<void> => done(call(() => stage19Commands.cancelRedirect(operationId))),
};

// ---- Stage 19 (decisions 0056, 0057): contact groups, vCard, mbox, Thunderbird takeover ----
import {
  commands as stage19cCommands,
  MANY_RECIPIENTS,
  MAX_CONTACT_LIST_MEMBERS,
  MAX_CONTACT_LIST_NAME_CHARS,
  type ContactExport,
  type ContactList,
  type ContactListId,
  type ContactListMember,
  type ContactListSummary,
  type MboxJob,
  type MboxJobId,
  type MboxStart,
  type TakeoverAccount,
  type TakeoverApplied,
  type TakeoverFolder,
  type TakeoverIdentity,
  type TakeoverOpen,
  type TakeoverPreview,
  type TakeoverToken,
  type ThunderbirdProfile,
  type VcardExportOutcome,
  type VcardImportOutcome,
  type VcardImportProblemKind,
  type VcardImportReport,
  type VcardVersionChoice,
} from "../generated/bindings";

export { MANY_RECIPIENTS, MAX_CONTACT_LIST_MEMBERS, MAX_CONTACT_LIST_NAME_CHARS };
export type {
  ContactExport,
  ContactList,
  ContactListId,
  ContactListMember,
  ContactListSummary,
  MboxJob,
  MboxJobId,
  MboxStart,
  TakeoverAccount,
  TakeoverApplied,
  TakeoverFolder,
  TakeoverIdentity,
  TakeoverOpen,
  TakeoverPreview,
  TakeoverToken,
  ThunderbirdProfile,
  VcardExportOutcome,
  VcardImportOutcome,
  VcardImportProblemKind,
  VcardImportReport,
  VcardVersionChoice,
};

/**
 * Stage 19: contact groups (distribution lists) on the contacts page and in the composer, and
 * vCard import and export. Every change comes back as `contactsChanged` to every window.
 */
export const contactListIpc = {
  list: (): Promise<ContactListSummary[]> => call(() => stage19cCommands.listContactLists()),
  get: (id: ContactListId): Promise<ContactList> => call(() => stage19cCommands.getContactList(id)),
  create: (name: string, members: Address[]): Promise<ContactList> => call(() => stage19cCommands.createContactList(name, members)),
  rename: (id: ContactListId, name: string): Promise<ContactList> => call(() => stage19cCommands.renameContactList(id, name)),
  remove: (id: ContactListId): Promise<void> => done(call(() => stage19cCommands.deleteContactList(id))),
  addMembers: (id: ContactListId, members: Address[]): Promise<ContactList> =>
    call(() => stage19cCommands.addContactListMembers(id, members)),
  removeMember: (id: ContactListId, email: string): Promise<ContactList> =>
    call(() => stage19cCommands.removeContactListMember(id, email)),
  /** The composer's autocomplete: every word of the query starts a word of the group's name. */
  suggest: (query: string, limit: number): Promise<ContactListSummary[]> => call(() => stage19cCommands.suggestContactLists(query, limit)),
  /** The system's open dialog for a `.vcf` file, then the import. */
  importVcards: (): Promise<VcardImportOutcome> => call(() => stage19cCommands.importVcards()),
  /** The system's save dialog, then the export. */
  exportVcards: (exported: ContactExport, version: VcardVersionChoice): Promise<VcardExportOutcome> =>
    call(() => stage19cCommands.exportVcards(exported, version)),
};

/** Stage 19: a folder exported as mbox, an mbox file imported into a folder (through the outbox). */
export const mboxIpc = {
  exportFolder: (mailboxId: MailboxId): Promise<MboxStart> => call(() => stage19cCommands.exportMailboxMbox(mailboxId)),
  importIntoFolder: (mailboxId: MailboxId): Promise<MboxStart> => call(() => stage19cCommands.importMailboxMbox(mailboxId)),
  cancel: (id: MboxJobId): Promise<MboxJob> => call(() => stage19cCommands.cancelMboxJob(id)),
  jobs: (): Promise<MboxJob[]> => infallible(() => stage19cCommands.listMboxJobs()),
};

/**
 * Stage 19: taking over a Thunderbird profile. The core never reads passwords; an account goes
 * through the normal setup (the user types the password there) and starts read-only.
 */
export const takeoverIpc = {
  profiles: (): Promise<ThunderbirdProfile[]> => call(() => stage19cCommands.listThunderbirdProfiles()),
  open: (index: number): Promise<TakeoverPreview> => call(() => stage19cCommands.openThunderbirdProfile(index)),
  /** The system's folder dialog. */
  choose: (): Promise<TakeoverOpen> => call(() => stage19cCommands.chooseThunderbirdProfile()),
  /**
   * Stage 28 (decision 0096): `embedRemoteImages` fetches the images from the network of its HTML
   * signatures once and embeds them; otherwise they are removed.
   */
  applyAccount: (token: TakeoverToken, index: number, accountId: AccountId, embedRemoteImages: boolean): Promise<TakeoverApplied> =>
    call(() => stage19cCommands.applyThunderbirdAccount(token, index, accountId, embedRemoteImages)),
  importFolder: (token: TakeoverToken, index: number, mailboxId: MailboxId): Promise<MboxJob> =>
    call(() => stage19cCommands.importThunderbirdFolder(token, index, mailboxId)),
};

// ---------------------------------------------------------------------------------------------
// Stage 21 (decisions 0069, 0070): running in the background, pausing notifications, starting
// with the system, the tray menu's texts and the main window's lifecycle.

import {
  commands as desktopCommands,
  events as desktopEvents,
  type Autostart,
  type BackgroundSettings,
  type DesktopTexts,
  type LocalTime,
  type NotificationPause,
  type PauseNotifications,
} from "../generated/bindings";

export type { Autostart, BackgroundSettings, DesktopTexts, LocalTime, NotificationPause, PauseNotifications };

export const desktopIpc = {
  /** Whether closing the main window keeps the app running, and the macOS menu-bar icon. */
  getBackgroundSettings: (): Promise<BackgroundSettings> => call(() => desktopCommands.getBackgroundSettings()),
  setBackgroundSettings: (settings: BackgroundSettings): Promise<BackgroundSettings> =>
    call(() => desktopCommands.setBackgroundSettings(settings)),
  /** Whether the app starts with the system, as the system has it; `available` false in development builds. */
  getAutostart: (): Promise<Autostart> => infallible(() => desktopCommands.getAutostart()),
  setAutostart: (enabled: boolean): Promise<Autostart> => call(() => desktopCommands.setAutostart(enabled)),
  /** Whether notifications are paused now, and until when. */
  getNotificationPause: (): Promise<NotificationPause> => call(() => desktopCommands.getNotificationPause()),
  /** For an hour, until 08:00 tomorrow, or resume (`notificationPauseChanged`). */
  pauseNotifications: (choice: PauseNotifications): Promise<NotificationPause> =>
    call(() => desktopCommands.pauseNotifications(choice)),
  /** The tray menu's texts in the UI's language; the core keeps them for a start in the background. */
  setDesktopTexts: (texts: DesktopTexts): Promise<void> => done(call(() => desktopCommands.setDesktopTexts(texts))),
  /** The main window's page listens to core events: requests that waited for it follow. */
  mainWindowReady: (): Promise<void> => infallible(() => desktopCommands.mainWindowReady()).then(() => undefined),
  /** The answer to the one-time note: into the background, or quit. */
  closeMainWindow: (quit: boolean): Promise<void> => done(call(() => desktopCommands.closeMainWindow(quit))),
  /** Stage 31: this page saves its drafts when the shell asks (`onSaveDraftsAsked`). */
  draftSavesReady: (): Promise<void> => infallible(() => desktopCommands.draftSavesReady()).then(() => undefined),
  /** The page saved what was typed (`failed`: not all of it); the window may close, the app quit. */
  draftsSaved: (request: number, failed: boolean): Promise<void> =>
    infallible(() => desktopCommands.draftsSaved(request, failed)).then(() => undefined),
  /** The window is about to close or the app to quit: the page saves its open drafts. */
  onSaveDraftsAsked: async (handler: (request: number) => void): Promise<Unsubscribe> => {
    try {
      return await desktopEvents.saveDraftsAsked.listen((event) => {
        handler(event.payload.request);
      });
    } catch (e) {
      throw toCoreError(e);
    }
  },
  /** The user closed the main window for the first time: the page explains running in the background. */
  onCloseToBackgroundAsked: async (handler: () => void): Promise<Unsubscribe> => {
    try {
      return await desktopEvents.closeToBackgroundAsked.listen(() => {
        handler();
      });
    } catch (e) {
      throw toCoreError(e);
    }
  },
};

// ---------------------------------------------------------------------------------------------
// Stage 22, item 6 (decision 0077): the learning spam filter. It learns on this device from
// "Spam" and "Not spam" (`applyAction`) and on request from existing mail; only its switch is
// synchronised. Events: `spamFilterChanged` (status), `spamFiltered` (new mail moved or marked).

import {
  commands as spamCommands,
  type SpamFilterMark,
  type SpamFilterSettings,
  type SpamFilterStatus,
  type SpamLearning,
  type SpamLearningState,
  type SpamVerdict,
} from "../generated/bindings";

export type { SpamFilterMark, SpamFilterSettings, SpamFilterStatus, SpamLearning, SpamLearningState, SpamVerdict };

/** Stage 22 limits of the IPC contract that the bindings do not export. */
export const SPAM_LIMITS = {
  /** `markSpamLocally`: messages per call. */
  feedbackMessages: 500,
  /** `setSpamFilter`: excluded accounts. */
  excludedAccounts: 100,
} as const;

export const spamIpc = {
  getStatus: (): Promise<SpamFilterStatus> => call(() => spamCommands.getSpamFilter()),
  /** On or off and the excluded accounts (synchronised); turning it off stops learning. */
  setSettings: (settings: SpamFilterSettings): Promise<SpamFilterStatus> => call(() => spamCommands.setSpamFilter(settings)),
  /** Learns from the junk folders and read inbox mail in the background. `invalid_argument` while off. */
  learnFromMail: (): Promise<SpamFilterStatus> => call(() => spamCommands.learnSpamFromMail()),
  cancelLearning: (): Promise<void> => infallible(() => spamCommands.cancelSpamLearning()),
  /** Forgets everything learned on this device and the filter's marks. */
  forget: (): Promise<SpamFilterStatus> => call(() => spamCommands.forgetSpamFilter()),
  /** The filter's verdict on a message, or null. */
  getVerdict: (messageId: MessageId): Promise<SpamVerdict | null> => call(() => spamCommands.getSpamVerdict(messageId)),
  /** "Spam" or "Not spam" on this device only (accounts that may not write or have no junk folder). */
  markLocally: (messageIds: MessageId[], spam: boolean): Promise<number> =>
    call(() => spamCommands.markSpamLocally(messageIds, spam)),
};

// ---- Stage 24 (decision 0092): whether the sender is who they claim to be ----
import {
  commands as senderCommands,
  type LookalikeKind,
  type SenderCheck,
  type SenderReason,
  type TrustedSender,
} from "../generated/bindings";

export type { LookalikeKind, SenderCheck, SenderReason, TrustedSender };

export const senderIpc = {
  /** Trusts an address: no warning for it any more (synchronised). The answer is the whole list. */
  trust: (address: string): Promise<TrustedSender[]> => call(() => senderCommands.trustSender(address)),
  /** No longer trusts an address. The answer is the whole list. */
  untrust: (address: string): Promise<TrustedSender[]> => call(() => senderCommands.untrustSender(address)),
  list: (): Promise<TrustedSender[]> => call(() => senderCommands.listTrustedSenders()),
};
