import { Bell, Newspaper, type LucideIcon } from "lucide-react";
import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { cx } from "../../components/cx";
import type { MessageCategory, MessageListItem } from "../../services/ipc";
import type { MessageListSource } from "../messages/listSource";
import { useInboxSettings } from "./queries";

/**
 * Stage 24 (decision 0089): the categories a row of the inbox shows apart from people's mail, by
 * an icon before the sender and a quieter look.
 */
export type RowCategory = Exclude<MessageCategory, "person">;

/** Bell for notifications, newspaper for newsletters: in rows and on the bundle row. */
export const CATEGORY_ICONS: Record<RowCategory, LucideIcon> = {
  notification: Bell,
  newsletter: Newspaper,
};

/**
 * The category a row shows: a notification's or a newsletter's (after the user's sender rules),
 * null for people's mail and mail not sorted yet. Important senders stay strong whatever their
 * category, like people's mail. A conversation row shows its row message's category, the newest
 * message of the conversation in the inbox: the one the core bundles the conversation by.
 */
export function rowCategoryOf(item: MessageListItem): RowCategory | null {
  if (item.important) return null;
  return item.category === "notification" || item.category === "newsletter" ? item.category : null;
}

/** The source's rows with their category in their decoration (`RowDecoration.category`). */
export function withRowCategories(source: MessageListSource): MessageListSource {
  const decorate = source.decorate;
  return {
    ...source,
    decorate: (item) => {
      const decoration = decorate?.(item);
      const category = rowCategoryOf(item);
      return category ? { ...decoration, category } : decoration;
    },
  };
}

/**
 * The rows of an inbox (an account's or the unified one, in every list it has: sorted, "Unread
 * only", "Unread first", another order, the quick filter, rows or table) with their category,
 * while categories are on. Off, or while the setting is not known yet, the rows stay as they are.
 */
export function useRowCategories(source: MessageListSource, inbox: boolean): MessageListSource;
export function useRowCategories(source: MessageListSource | undefined, inbox: boolean): MessageListSource | undefined;
export function useRowCategories(source: MessageListSource | undefined, inbox: boolean): MessageListSource | undefined {
  const on = useInboxSettings(inbox).data?.categories === true && inbox;
  return useMemo(() => (on && source ? withRowCategories(source) : source), [on, source]);
}

/**
 * The sender's weight and colour: people's mail strong (bold while unread, semibold read), a
 * notification's or newsletter's quiet (regular, muted), unread or not.
 */
export function senderTone(unread: boolean, category: RowCategory | null | undefined): string {
  if (category) return "font-regular text-secondary";
  return cx("text-primary", unread ? "font-bold" : "font-semibold");
}

/**
 * The subject's weight and colour: people's mail semibold while unread; a notification's or
 * newsletter's never bolder than regular, in the primary text while unread and muted once read,
 * so unread still shows where the box takes the dot's place (hover, several selected).
 */
export function subjectTone(unread: boolean, category: RowCategory | null | undefined): string {
  if (category) return unread ? "text-primary" : "text-secondary";
  return unread ? "font-semibold text-primary" : "text-primary";
}

/**
 * The category's icon before the sender (and on the bundle row), as large and as fine as the
 * row's other symbols. Drawn only: the row's name says the category in words; the tooltip says
 * it to the mouse (`tooltip`, off on the bundle row, whose name stands beside it).
 */
export function CategoryIcon({
  category,
  tooltip = true,
  "data-testid": testId = "row-category",
}: {
  category: RowCategory;
  tooltip?: boolean;
  "data-testid"?: string;
}) {
  const { t } = useTranslation();
  const Icon = CATEGORY_ICONS[category];
  return (
    <span
      aria-hidden
      {...(tooltip && { title: t(`comfort.rowCategory.${category}`) })}
      className="flex shrink-0"
      data-testid={testId}
      data-category={category}
    >
      <Icon className="size-(--ui-icon-small) text-tertiary" strokeWidth={1.75} />
    </span>
  );
}
