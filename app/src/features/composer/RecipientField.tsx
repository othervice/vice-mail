import { UsersRound, X } from "lucide-react";
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cx } from "../../components/cx";
import { FLOATING_LAYER, inBody, useFloating } from "../../components/floating";
import { contactListIpc, toCoreError, type Address, type ContactListSummary, type ContactSuggestion, type CoreError } from "../../services/ipc";
import { useContactListSuggestions } from "../contacts/groups/queries";
import { addAddresses, addressFull, addressLabel, completeAddress, looksLikeAddress, parseAddressList, sameAddress } from "./addresses";
import { useContactSuggestions } from "./queries";

/**
 * Stage 8: the composer's fields have no frame of their own, so their row shows the focus ring
 * while the field in it has the keyboard focus (the chips' buttons keep their own ring).
 */
export const FIELD_ROW_FOCUS =
  "has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-2 has-[input:focus-visible]:outline-focus-ring";

interface RecipientFieldProps {
  /** "To", "Cc", "Bcc": the visible label and the field's name for screen readers. */
  label: string;
  addresses: readonly Address[];
  onChange: (addresses: Address[]) => void;
  onBlur: () => void;
  /** The address the core refused (`invalid_address`), marked until it is changed. */
  refused: string | null;
  autoFocus?: boolean;
  disabled?: boolean;
  /** Controls at the end of the row (e.g. "Cc", "Bcc" to show those fields). */
  trailing?: ReactNode;
  /**
   * Stage 19 (decision 0056): a contact group was chosen: the parent adds its members (to its
   * newest list; they arrive from the core a moment later) and may suggest Bcc for many
   * recipients. Without it, groups are not suggested. Stage 31: the parent gets the promise, so a
   * send can wait for the members; the field says itself when they could not be read.
   */
  onGroup?: (members: Promise<Address[]>) => void;
  /**
   * Stage 23 (decision 0086): the composer card's look: 24 px insets, a small grey label,
   * chips on the chip tone without a hairline.
   */
  look?: "card";
  "data-testid"?: string;
}

const suggestionAddress = (s: ContactSuggestion): Address => ({ name: s.name, email: s.email });

/** One entry of the suggestions: a contact group (stage 19) or a contact. */
type Option = { kind: "group"; group: ContactListSummary } | { kind: "contact"; contact: ContactSuggestion };

/**
 * Recipients as chips. Typing a comma, semicolon or Enter (or leaving the field) turns the text
 * into chips; pasting a list splits it. Backspace in the empty field removes the last chip.
 * Suggestions come from addresses of earlier mail (WAI-ARIA combobox: Up and Down choose, Enter
 * or Tab takes, Escape closes); a whole address typed out wins over them. A chip that cannot be an address is marked; the core checks every
 * address again when the message is sent. Stage 29 (decision 0098): the suggestions lie over
 * everything, as wide as the row's content, and stay inside the window (`useFloating`): the
 * composer's fields scroll, and the list was cut off at their end.
 */
export function RecipientField({
  label,
  addresses,
  onChange,
  onBlur,
  refused,
  autoFocus = false,
  disabled = false,
  trailing,
  onGroup,
  look,
  ...rest
}: RecipientFieldProps) {
  const card = look === "card";
  const { t } = useTranslation();
  const inputId = useId();
  const listId = useId();
  const invalidId = useId();
  const input = useRef<HTMLInputElement>(null);
  const row = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const [text, setText] = useState("");
  /** The option the user moved to with the arrow keys; null: the first one is offered. */
  const [active, setActive] = useState<number | null>(null);
  const [closed, setClosed] = useState(false);
  const suggestions = useContactSuggestions(text);
  const groupSuggestions = useContactListSuggestions(onGroup ? text : "");
  const [groupError, setGroupError] = useState<CoreError | null>(null);
  const options: Option[] = [
    ...(onGroup ? (groupSuggestions.data ?? []).map((group): Option => ({ kind: "group", group })) : []),
    ...suggestions
      .filter((s) => !addresses.some((a) => sameAddress(a, suggestionAddress(s))))
      .map((contact): Option => ({ kind: "contact", contact })),
  ];
  const listOpen = !closed && text.trim() !== "" && options.length > 0;
  // A whole address typed out wins over the suggestions, but for this very address with its name;
  // one chosen with the arrow keys is taken all the same.
  const typed = completeAddress(text);
  const offered = typed ? options.findIndex((o) => o.kind === "contact" && sameAddress(typed, suggestionAddress(o.contact))) : 0;
  const highlighted = active !== null ? Math.min(active, options.length - 1) : offered;
  useFloating({ open: listOpen, anchor: row, floating: list, width: "content" });
  const invalid = addresses.filter((a) => !looksLikeAddress(a.email) || a.email.toLowerCase() === refused?.toLowerCase());

  const commit = (value: string) => {
    const parsed = parseAddressList(value);
    if (parsed.length > 0) onChange(addAddresses(addresses, parsed));
    setText("");
    setActive(null);
  };
  // Stage 19: a group becomes its members (the parent adds them when they arrived).
  const takeGroup = (group: ContactListSummary) => {
    setGroupError(null);
    const members = contactListIpc.get(group.id).then((list) => list.members.map((m): Address => ({ name: m.name, email: m.email })));
    members.catch((e: unknown) => {
      setGroupError(toCoreError(e));
    });
    onGroup?.(members);
  };
  const take = (option: Option) => {
    if (option.kind === "group") takeGroup(option.group);
    else onChange(addAddresses(addresses, [suggestionAddress(option.contact)]));
    setText("");
    setActive(null);
  };
  const remove = (address: Address) => {
    onChange(addresses.filter((a) => a !== address));
    input.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (listOpen && (event.key === "ArrowDown" || event.key === "ArrowUp")) {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setActive(highlighted < 0 && step < 0 ? options.length - 1 : (highlighted + step + options.length) % options.length);
      return;
    }
    if (listOpen && event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      setClosed(true);
      return;
    }
    const chosen = listOpen ? options[highlighted] : undefined;
    if ((event.key === "Enter" || (event.key === "Tab" && !event.shiftKey)) && chosen) {
      event.preventDefault();
      // Cmd/Ctrl+Enter takes the suggestion; it does not send in the same breath.
      if (event.metaKey || event.ctrlKey) event.stopPropagation();
      take(chosen);
      return;
    }
    if ((event.key === "Enter" || event.key === "," || event.key === ";") && text.trim() !== "") {
      // Enter with Cmd/Ctrl is "send": the text still becomes a chip first (the composer saves after).
      if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) event.preventDefault();
      commit(text);
      return;
    }
    if (event.key === "Backspace" && text === "" && addresses.length > 0) {
      event.preventDefault();
      onChange(addresses.slice(0, -1));
    }
  };

  const onPaste = (event: ClipboardEvent<HTMLInputElement>) => {
    const pasted = event.clipboardData.getData("text");
    if (!/[,;\n]/.test(pasted)) return;
    event.preventDefault();
    commit(text + pasted);
  };

  // The first line is 32 px high like the subject's field and the "Cc"/"Bcc" buttons at the end:
  // label, chips and buttons share its middle; further lines of chips go below.
  return (
    <div
      ref={row}
      className={cx("relative flex min-w-0 items-start gap-2 border-b border-border-subtle py-1", card ? "px-6" : "px-4", FIELD_ROW_FOCUS)}
      data-testid={rest["data-testid"]}
    >
      <label htmlFor={inputId} className={cx("flex h-8 w-12 shrink-0 items-center text-tertiary", card ? "text-12" : "text-13")}>
        {label}
      </label>
      <ul aria-label={label} className="flex min-w-0 flex-1 flex-wrap items-center gap-1 py-1">
        {addresses.map((address) => {
          const bad = invalid.includes(address);
          return (
            <li
              key={address.email.toLowerCase()}
              className={cx(
                "flex max-w-full items-center gap-1 h-6 rounded-full border ps-2 pe-1 text-13",
                bad ? "border-danger text-danger" : card ? "border-transparent bg-badge text-primary" : "border-border-subtle bg-hover text-primary",
              )}
              title={addressFull(address)}
              data-testid="recipient-chip"
              data-invalid={bad || undefined}
            >
              <span className="truncate">{addressLabel(address)}</span>
              {bad && <span className="sr-only">{t("composer.recipients.invalidChip")}</span>}
              <button
                type="button"
                disabled={disabled}
                aria-label={t("composer.recipients.remove", { address: addressFull(address) })}
                onClick={() => {
                  remove(address);
                }}
                className="flex size-4 shrink-0 items-center justify-center rounded-full text-secondary hover:bg-surface-raised hover:text-primary"
              >
                <X aria-hidden className="size-(--ui-icon-small)" strokeWidth={1.75} />
              </button>
            </li>
          );
        })}
        <li className="min-w-12 flex-1">
          <input
            ref={input}
            id={inputId}
            value={text}
            disabled={disabled}
            autoFocus={autoFocus}
            role="combobox"
            aria-expanded={listOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={listOpen && highlighted >= 0 ? `${listId}-${String(highlighted)}` : undefined}
            aria-invalid={invalid.length > 0 || undefined}
            aria-describedby={invalid.length > 0 ? invalidId : undefined}
            autoComplete="off"
            spellCheck={false}
            onChange={(e) => {
              const value = e.target.value;
              setClosed(false);
              setActive(null);
              // A comma or semicolon typed (or dropped in) ends an entry.
              if (/[,;]\s*$/.test(value) && !/"[^"]*$/.test(value)) commit(value);
              else setText(value);
            }}
            onKeyDown={onKeyDown}
            onPaste={onPaste}
            onBlur={() => {
              if (text.trim() !== "") commit(text);
              setClosed(true);
              onBlur();
            }}
            className="h-6 w-full min-w-0 bg-transparent text-13 text-primary outline-none"
            data-testid="recipient-input"
          />
        </li>
      </ul>
      {trailing && <div className="flex shrink-0 items-center gap-1">{trailing}</div>}
      {groupError && (
        <p role="alert" className={cx("absolute top-full z-10 mt-1 text-12 text-danger", card ? "inset-x-6" : "inset-x-4")} data-testid="recipient-group-error">
          {t("composer.recipients.groupFailed")}
        </p>
      )}
      {invalid.length > 0 && (
        <p id={invalidId} className="sr-only">
          {t("composer.recipients.invalid", { addresses: invalid.map((a) => a.email).join(", ") })}
        </p>
      )}
      {/* Always in the document, so `aria-controls` names an element; hidden while closed. */}
      {inBody(
        <ul
          ref={list}
          id={listId}
          role="listbox"
          aria-label={t("composer.recipients.suggestions")}
          hidden={!listOpen}
          className={cx(
            FLOATING_LAYER,
            "flex max-h-(--ui-picker-list-height) w-(--float-width) flex-col overflow-y-auto rounded-card border border-border bg-surface-raised py-1 shadow-floating",
          )}
          data-testid="recipient-suggestions"
        >
          {listOpen &&
            options.map((option, index) => (
              <li
                key={option.kind === "group" ? `group-${option.group.id}` : option.contact.email}
                id={`${listId}-${String(index)}`}
                role="option"
                aria-selected={index === highlighted}
                // The input keeps the focus; a click takes the option.
                onMouseDown={(e) => {
                  e.preventDefault();
                }}
                onClick={() => {
                  take(option);
                  input.current?.focus();
                }}
                className={cx(
                  "flex cursor-default flex-col px-3 py-1",
                  index === highlighted ? "bg-selected" : "hover:bg-hover",
                )}
                data-testid={option.kind === "group" ? "recipient-group-suggestion" : "recipient-suggestion"}
              >
                {option.kind === "group" ? (
                  <>
                    <span className="flex min-w-0 items-center gap-1 truncate text-13 text-primary">
                      <UsersRound aria-hidden className="size-(--ui-icon-small) shrink-0 text-secondary" strokeWidth={1.75} />
                      <span className="truncate">{option.group.name}</span>
                    </span>
                    <span className="truncate text-12 text-secondary">
                      {t("composer.recipients.groupMembers", { count: option.group.memberCount })}
                    </span>
                  </>
                ) : (
                  <>
                    <span className="truncate text-13 text-primary">{option.contact.name ?? option.contact.email}</span>
                    {option.contact.name && <span className="truncate text-12 text-secondary">{option.contact.email}</span>}
                  </>
                )}
              </li>
            ))}
        </ul>
      )}
    </div>
  );
}
