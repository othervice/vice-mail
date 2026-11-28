import { ShieldAlert, ShieldCheck } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { ErrorNotice } from "../../components/ErrorNotice";
import type { SenderCheck, SenderReason } from "../../services/ipc";
import { isTrusted, useSetSenderTrusted, useTrustedSenders } from "./senderQueries";

/** One reason as a sentence; every value is the core's (domains, addresses, the brand). */
export function useReasonText(): (reason: SenderReason) => string {
  const { t } = useTranslation();
  return (reason) => {
    switch (reason.kind) {
      case "ownAddressUnconfirmed":
        return t("reading.sender.reasons.ownAddressUnconfirmed", { address: reason.address });
      case "authFailed":
        return t("reading.sender.reasons.authFailed", { domain: reason.domain });
      case "nameHasAddress":
        return t("reading.sender.reasons.nameHasAddress", { named: reason.named, domain: reason.domain });
      case "nameClaimsBrand":
        return t("reading.sender.reasons.nameClaimsBrand", { brand: reason.brand, domain: reason.domain });
      case "nameOfContact":
        return t("reading.sender.reasons.nameOfContact", { name: reason.name, known: reason.known });
      case "lookalike":
        return t(`reading.sender.reasons.lookalike.${reason.how}`, {
          domain: reason.domain,
          imitates: reason.imitates,
          ascii: reason.ascii ?? reason.domain,
        });
      case "domainInSubdomain":
        return t("reading.sender.reasons.domainInSubdomain", { domain: reason.domain, named: reason.named, actual: reason.actual });
      case "foreignLetters":
        return t("reading.sender.reasons.foreignLetters", { domain: reason.domain, ascii: reason.ascii });
      case "authUnconfirmed":
        return t("reading.sender.reasons.authUnconfirmed", { domain: reason.domain });
    }
  };
}

/**
 * Stage 24 (decision 0092): a calm warning at the top of a message whose sender is probably not
 * who it claims to be, with one line per reason the core found (no network; the message's header,
 * the user's own addresses and contacts). "Trust sender" hides it for this exact address
 * (synchronised); right after, a quiet line offers to undo, and Settings → Reading lists the
 * trusted senders. Not printed.
 */
export function SenderWarning({ check }: { check: SenderCheck | null }) {
  const { t } = useTranslation();
  const list = useTrustedSenders((check?.reasons.length ?? 0) > 0);
  const change = useSetSenderTrusted();
  const reasonText = useReasonText();
  const titleId = useId();
  // The address trusted from this strip, for the undo line; it belongs to this message.
  const [justTrusted, setJustTrusted] = useState<string | null>(null);
  if (!check || check.reasons.length === 0) return null;
  const { address } = check;
  const trusted = isTrusted(list.data, address, check.trusted);

  if (trusted) {
    if (justTrusted !== address) return null;
    return (
      <div role="status" data-testid="sender-trusted" data-print-hide className="flex flex-col gap-2 rounded-card border border-border-subtle bg-canvas px-3 py-2">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <ShieldCheck aria-hidden className="size-(--ui-icon-small) shrink-0 text-secondary" strokeWidth={1.75} />
          <p className="min-w-0 flex-1 text-13 text-secondary">{t("reading.sender.trusted", { address })}</p>
          <Button
            variant="quiet"
            disabled={change.isPending}
            onClick={() => {
              change.mutate({ address, trusted: false });
            }}
            data-testid="sender-trust-undo"
          >
            {t("reading.sender.undo")}
          </Button>
        </div>
        {change.error && <ErrorNotice context={t("reading.sender.undoFailed")} error={change.error} />}
      </div>
    );
  }

  return (
    <div
      role="note"
      aria-labelledby={titleId}
      data-testid="sender-warning"
      data-reasons={check.reasons.map((reason) => reason.kind).join(" ")}
      data-print-hide
      className="flex gap-3 rounded-card border border-warning-line bg-warning-soft px-4 py-3"
    >
      <ShieldAlert aria-hidden className="mt-px size-(--ui-icon) shrink-0 text-warning" strokeWidth={1.75} />
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <p id={titleId} className="text-14 font-semibold text-primary">
          {t("reading.sender.title")}
        </p>
        <ul className="flex list-disc flex-col gap-1 ps-4 text-13 text-primary marker:text-warning" data-testid="sender-reasons">
          {check.reasons.map((reason, index) => (
            <li key={`${reason.kind}-${String(index)}`} className="break-words">
              {reasonText(reason)}
            </li>
          ))}
        </ul>
        <p className="text-12 text-secondary">{t("reading.sender.hint")}</p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            variant="secondary"
            disabled={change.isPending}
            aria-label={t("reading.sender.trustLabel", { address })}
            onClick={() => {
              setJustTrusted(address);
              change.mutate({ address, trusted: true });
            }}
            data-testid="sender-trust"
          >
            {t("reading.sender.trust")}
          </Button>
        </div>
        {change.error && <ErrorNotice context={t("reading.sender.trustFailed")} error={change.error} />}
      </div>
    </div>
  );
}
