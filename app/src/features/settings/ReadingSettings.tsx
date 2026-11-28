import { useId, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { ChoiceGroup, type ChoiceOption } from "../../components/ChoiceGroup";
import { cx } from "../../components/cx";
import { ErrorNotice } from "../../components/ErrorNotice";
import { SETTING_ANCHOR_CLASS, settingAnchor } from "../../components/settingAnchor";
import { SettingsSection } from "../../components/SettingsSection";
import { Switch } from "../../components/Switch";
import type { Account, DarkMails, MarkReadOnOpen, PrefetchPeriod, PrefetchSettings, SwipeAction } from "../../services/ipc";
import { accountFill } from "../accounts/accountColor";
import { useAccounts } from "../accounts/queries";
import { useReadingPreferences, useSetReadingPreferences } from "../actions/queries";
import { formatSize } from "../reading/format";
import { SWIPE_ACTIONS, useSwipeStore } from "../messages/swipe/preference";
import { useConversationStore } from "../threads/preference";
import {
  usePrefetchSettings,
  usePrefetchStatus,
  useRemoteSenders,
  useRevokeRemoteContent,
  useSetPrefetchSettings,
} from "../reading/queries";
import { useSetSenderTrusted, useTrustedSenders } from "../reading/senderQueries";

const MIB = 1024 * 1024;

const PERIODS: readonly PrefetchPeriod[] = ["days7", "days30", "days90", "days365", "all"];

/** Size limits offered; 0 stores only the text of every message. The core default is 5 MiB. */
const SIZE_LIMITS: readonly number[] = [0, MIB, 5 * MIB, 25 * MIB, 100 * MIB];

interface BlockProps {
  title: string;
  description: string;
  /** A line above, to set it apart from the block before. */
  divided?: boolean;
  children: ReactNode;
}

function Block({ title, description, divided = false, children }: BlockProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className={cx("flex flex-col gap-4", divided && "border-t border-border pt-6")}>
      {/* Stage 22 (decision 0073): found by the settings search with its description. */}
      <div {...settingAnchor(title)} className={cx("flex flex-col gap-1", SETTING_ANCHOR_CLASS)}>
        <h3 id={headingId} className="text-14 font-semibold text-primary">
          {title}
        </h3>
        <p className="text-13 text-secondary">{description}</p>
      </div>
      {children}
    </section>
  );
}

function AccountName({ account }: { account: Account }) {
  const { t } = useTranslation();
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span aria-hidden className={cx("size-(--ui-dot) shrink-0 rounded-full", accountFill(account.color))} />
      <span className="truncate text-13 font-medium text-primary">
        {account.displayName ? t("nav.account", { name: account.displayName, email: account.email }) : account.email}
      </span>
    </span>
  );
}

function PrefetchStatusLine({ account }: { account: Account }) {
  const { t, i18n } = useTranslation();
  const status = usePrefetchStatus(account.id);
  let text: string | null = null;
  if (status.data) {
    const { state, done, total, bytes } = status.data;
    text =
      state === "running"
        ? t("settings.reading.prefetch.status.running", { done, total, size: formatSize(bytes, i18n.language) })
        : t(`settings.reading.prefetch.status.${state}`);
  }
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1" data-testid={`prefetch-status-${account.id}`}>
      <AccountName account={account} />
      {text && <span className="text-13 text-secondary">{text}</span>}
      {status.isError && <span className="text-13 text-danger">{t("settings.reading.prefetch.status.unknown")}</span>}
    </li>
  );
}

function PrefetchBlock({ accounts }: { accounts: readonly Account[] }) {
  const { t, i18n } = useTranslation();
  const settings = usePrefetchSettings();
  const save = useSetPrefetchSettings();
  const current = settings.data;

  const periods: ChoiceOption<PrefetchPeriod>[] = PERIODS.map((value) => ({
    value,
    label: t(`settings.reading.prefetch.period.${value}`),
  }));
  // A limit set elsewhere (another version of the app) stays selectable as it is.
  const limits = current && !SIZE_LIMITS.includes(current.maxMessageSize) ? [...SIZE_LIMITS, current.maxMessageSize] : SIZE_LIMITS;
  const sizes: ChoiceOption<string>[] = [...limits]
    .sort((a, b) => a - b)
    .map((bytes) => ({
      value: String(bytes),
      label: bytes === 0 ? t("settings.reading.prefetch.size.textOnly") : formatSize(bytes, i18n.language),
    }));
  const update = (next: Partial<PrefetchSettings>) => {
    if (current) save.mutate({ ...current, ...next });
  };

  return (
    <>
      {settings.isError && (
        <ErrorNotice
          context={t("settings.reading.prefetch.loadFailed")}
          error={settings.error}
          onRetry={() => {
            void settings.refetch();
          }}
        />
      )}
      {current && (
        <>
          <ChoiceGroup
            label={t("settings.reading.prefetch.period.label")}
            description={t("settings.reading.prefetch.period.description")}
            value={current.period}
            options={periods}
            onChange={(period) => {
              update({ period });
            }}
          />
          <ChoiceGroup
            label={t("settings.reading.prefetch.size.label")}
            description={t("settings.reading.prefetch.size.description")}
            value={String(current.maxMessageSize)}
            options={sizes}
            onChange={(value) => {
              update({ maxMessageSize: Number(value) });
            }}
          />
        </>
      )}
      {save.isError && <ErrorNotice context={t("errors.context.savePreferences")} error={save.error} />}
      {accounts.length > 0 && (
        <ul aria-label={t("settings.reading.prefetch.status.label")} className="flex flex-col gap-2">
          {accounts.map((account) => (
            <PrefetchStatusLine key={account.id} account={account} />
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * Decision 0039: one row per conversation (the default) or per message, in every list that can
 * show conversations. A UI preference of the core, synced like the text size; the header's switch
 * and the list's menu change the same value.
 */
function ConversationsBlock() {
  const { t } = useTranslation();
  const on = useConversationStore((state) => state.on);
  const setOn = useConversationStore((state) => state.setOn);
  const saveError = useConversationStore((state) => state.saveError);
  const options: ChoiceOption<"on" | "off">[] = [
    { value: "on", label: t("threads.setting.on") },
    { value: "off", label: t("threads.setting.off") },
  ];
  return (
    <Block divided title={t("threads.setting.title")} description={t("threads.setting.description")}>
      <ChoiceGroup
        label={t("threads.setting.label")}
        value={on ? "on" : "off"}
        options={options}
        onChange={(value) => {
          setOn(value === "on");
        }}
      />
      {saveError && <ErrorNotice context={t("threads.setting.saveFailed")} error={saveError} />}
    </Block>
  );
}

/**
 * Stage 24 (decision 0090): what swiping a list row with two fingers left and right does, each
 * one of the row's quick actions or nothing. A UI preference of the core, synced like the text
 * size.
 */
function SwipeBlock() {
  const { t } = useTranslation();
  const actions = useSwipeStore((state) => state.actions);
  const setActions = useSwipeStore((state) => state.setActions);
  const saveError = useSwipeStore((state) => state.saveError);
  const options: ChoiceOption<SwipeAction>[] = SWIPE_ACTIONS.map((value) => ({ value, label: t(`swipe.actions.${value}`) }));
  return (
    <Block divided title={t("swipe.setting.title")} description={t("swipe.setting.description")}>
      <div className="flex flex-col gap-4" data-testid="setting-swipe">
        <ChoiceGroup
          label={t("swipe.setting.left")}
          value={actions.left}
          options={options}
          onChange={(left) => {
            setActions({ ...actions, left });
          }}
        />
        <ChoiceGroup
          label={t("swipe.setting.right")}
          value={actions.right}
          options={options}
          onChange={(right) => {
            setActions({ ...actions, right });
          }}
        />
      </div>
      {saveError && <ErrorNotice context={t("swipe.setting.saveFailed")} error={saveError} />}
    </Block>
  );
}

const MARK_READ: readonly MarkReadOnOpen[] = ["immediately", "afterDelay", "never"];

/** When an opened message counts as read (stage 4). Only accounts with writes on are marked. */
function MarkReadBlock() {
  const { t } = useTranslation();
  const preferences = useReadingPreferences();
  const save = useSetReadingPreferences();
  const options: ChoiceOption<MarkReadOnOpen>[] = MARK_READ.map((value) => ({
    value,
    label: t(`settings.reading.markRead.${value}`),
  }));
  return (
    <Block title={t("settings.reading.markRead.title")} description={t("settings.reading.markRead.description")}>
      {preferences.isError && (
        <ErrorNotice
          context={t("settings.reading.markRead.loadFailed")}
          error={preferences.error}
          onRetry={() => {
            void preferences.refetch();
          }}
        />
      )}
      {preferences.data && (
        <ChoiceGroup
          label={t("settings.reading.markRead.label")}
          value={preferences.data.markReadOnOpen}
          options={options}
          onChange={(markReadOnOpen) => {
            save.mutate({ ...preferences.data, markReadOnOpen });
          }}
        />
      )}
      {save.isError && <ErrorNotice context={t("errors.context.savePreferences")} error={save.error} />}
    </Block>
  );
}

const DARK_MAILS: readonly DarkMails[] = ["adapted", "light"];

/**
 * Stage 21 (decision 0066): HTML mail with colours of its own in the dark theme, adapted by the
 * core (the default) or on its white canvas. Synced; a message opened afterwards shows it.
 */
function DarkMailsBlock() {
  const { t } = useTranslation();
  const preferences = useReadingPreferences();
  const save = useSetReadingPreferences();
  const options: ChoiceOption<DarkMails>[] = DARK_MAILS.map((value) => ({
    value,
    label: t(`settings.reading.darkMails.${value}`),
  }));
  return (
    <Block divided title={t("settings.reading.darkMails.title")} description={t("settings.reading.darkMails.description")}>
      {preferences.data && (
        <div className="flex flex-col gap-2" data-testid="setting-dark-mails">
          <ChoiceGroup
            label={t("settings.reading.darkMails.label")}
            value={preferences.data.darkMails ?? "adapted"}
            options={options}
            onChange={(darkMails) => {
              save.mutate({ ...preferences.data, darkMails });
            }}
          />
          <p className="text-13 text-secondary">{t("settings.reading.darkMails.hint")}</p>
        </div>
      )}
      {save.isError && <ErrorNotice context={t("errors.context.savePreferences")} error={save.error} />}
    </Block>
  );
}

/**
 * Stage 20 (decision 0058): tracker protection. Both on by default and synced; a message opened
 * afterwards renders with the new setting.
 */
function TrackersBlock() {
  const { t } = useTranslation();
  const preferences = useReadingPreferences();
  const save = useSetReadingPreferences();
  return (
    <Block divided title={t("settings.reading.trackers.title")} description={t("settings.reading.trackers.description")}>
      {preferences.data && (
        <>
          <Switch
            label={t("settings.reading.trackers.block")}
            description={t("settings.reading.trackers.blockHint")}
            checked={preferences.data.blockTrackers ?? true}
            onChange={(blockTrackers) => {
              save.mutate({ ...preferences.data, blockTrackers });
            }}
            data-testid="setting-block-trackers"
          />
          <Switch
            label={t("settings.reading.trackers.cleanLinks")}
            description={t("settings.reading.trackers.cleanLinksHint")}
            checked={preferences.data.cleanLinks ?? true}
            onChange={(cleanLinks) => {
              save.mutate({ ...preferences.data, cleanLinks });
            }}
            data-testid="setting-clean-links"
          />
        </>
      )}
      {save.isError && <ErrorNotice context={t("errors.context.savePreferences")} error={save.error} />}
    </Block>
  );
}

function SenderList({ account }: { account: Account }) {
  const { t } = useTranslation();
  const senders = useRemoteSenders(account.id);
  const revoke = useRevokeRemoteContent(account.id);
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2" data-testid={`remote-senders-${account.id}`}>
      <h4 id={headingId}>
        <AccountName account={account} />
      </h4>
      {senders.isError && (
        <ErrorNotice
          context={t("settings.reading.remote.loadFailed")}
          error={senders.error}
          onRetry={() => {
            void senders.refetch();
          }}
        />
      )}
      {senders.data?.length === 0 && <p className="text-13 text-secondary">{t("settings.reading.remote.empty")}</p>}
      {senders.data && senders.data.length > 0 && (
        <ul className="flex flex-col gap-1">
          {senders.data.map((sender) => (
            <li key={sender} className="flex items-center justify-between gap-3 rounded-card px-3 py-1 hover:bg-hover">
              <span className="min-w-0 truncate text-13 text-primary select-text">{sender}</span>
              <Button
                variant="quiet"
                disabled={revoke.isPending}
                aria-label={t("settings.reading.remote.removeLabel", { sender })}
                onClick={() => {
                  revoke.mutate(sender);
                }}
                data-testid="revoke-sender"
              >
                {t("settings.reading.remote.remove")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      {revoke.isError && <ErrorNotice context={t("settings.reading.remote.removeFailed")} error={revoke.error} />}
    </section>
  );
}

/**
 * Settings → Reading: the read status, conversations, messages in the dark theme, tracker
 * protection, what is downloaded in advance, and whose external content loads.
 */
/**
 * Stage 24 (decision 0092): the senders the user trusts despite a warning that they may not be
 * genuine (synchronised). Trusting happens in the warning itself; here it can be taken back.
 */
function TrustedSendersBlock() {
  const { t } = useTranslation();
  const list = useTrustedSenders();
  const change = useSetSenderTrusted();
  return (
    <Block divided title={t("settings.reading.trusted.title")} description={t("settings.reading.trusted.description")}>
      <div className="flex flex-col gap-2" data-testid="trusted-senders-block">
        {list.isError && (
          <ErrorNotice
            context={t("settings.reading.trusted.loadFailed")}
            error={list.error}
            onRetry={() => {
              void list.refetch();
            }}
          />
        )}
        {list.data?.length === 0 && (
          <p className="text-13 text-secondary" data-testid="trusted-senders-empty">
            {t("settings.reading.trusted.empty")}
          </p>
        )}
        {list.data && list.data.length > 0 && (
          <ul aria-label={t("settings.reading.trusted.listLabel")} className="flex flex-col gap-1" data-testid="trusted-senders">
            {list.data.map((sender) => (
              <li key={sender.address} className="flex items-center justify-between gap-3 rounded-card px-3 py-1 hover:bg-hover">
                <span className="min-w-0 truncate text-13 text-primary select-text">{sender.address}</span>
                <Button
                  variant="quiet"
                  disabled={change.isPending}
                  aria-label={t("settings.reading.trusted.removeLabel", { address: sender.address })}
                  onClick={() => {
                    change.mutate({ address: sender.address, trusted: false });
                  }}
                  data-testid="untrust-sender"
                >
                  {t("settings.reading.trusted.remove")}
                </Button>
              </li>
            ))}
          </ul>
        )}
        {change.isError && <ErrorNotice context={t("settings.reading.trusted.removeFailed")} error={change.error} />}
      </div>
    </Block>
  );
}

export function ReadingSettings() {
  const { t } = useTranslation();
  const accounts = useAccounts();
  const list = accounts.data ?? [];
  return (
    <SettingsSection title={t("settings.reading.title")}>
      <MarkReadBlock />
      <ConversationsBlock />
      <SwipeBlock />
      <DarkMailsBlock />
      <TrackersBlock />
      <Block divided title={t("settings.reading.prefetch.title")} description={t("settings.reading.prefetch.description")}>
        <PrefetchBlock accounts={list} />
      </Block>
      <Block divided title={t("settings.reading.remote.title")} description={t("settings.reading.remote.description")}>
        {accounts.isError && (
          <ErrorNotice
            context={t("settings.accounts.loadFailed")}
            error={accounts.error}
            onRetry={() => {
              void accounts.refetch();
            }}
          />
        )}
        {accounts.isSuccess && list.length === 0 && <p className="text-13 text-secondary">{t("settings.reading.remote.noAccounts")}</p>}
        {list.map((account) => (
          <SenderList key={account.id} account={account} />
        ))}
      </Block>
      <TrustedSendersBlock />
    </SettingsSection>
  );
}
