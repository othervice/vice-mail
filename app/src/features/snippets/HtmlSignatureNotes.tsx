import { useTranslation } from "react-i18next";
import { Notice } from "../../components/Notice";
import type { HtmlSignatureReport, SignatureImageNote } from "../../services/ipc";
import { formatSize } from "../composer/addresses";

/** Whether cleaning removed anything the user should hear about. */
export function hasRemovals(report: HtmlSignatureReport): boolean {
  return (
    report.removedElements.length > 0 ||
    report.removedAttributes.length > 0 ||
    report.removedStyles.length > 0 ||
    report.removedLinks > 0 ||
    report.images.length > 0
  );
}

function ImageNote({ note }: { note: SignatureImageNote }) {
  const { t, i18n } = useTranslation();
  const { problem } = note;
  const text =
    problem.kind === "tooLarge"
      ? t("snippets.signatures.html.report.problems.tooLarge", {
          size: formatSize(problem.size, i18n.language),
          limit: formatSize(problem.limit, i18n.language),
        })
      : problem.kind === "tooMany"
        ? t("snippets.signatures.html.report.problems.tooMany", { limit: problem.limit })
        : t(`snippets.signatures.html.report.problems.${problem.kind}`);
  return <li className="break-all">{t("snippets.signatures.html.report.image", { index: note.index, source: note.source, problem: text })}</li>;
}

interface HtmlSignatureNotesProps {
  report: HtmlSignatureReport | null;
  /** After a save: what was removed (announced); otherwise what saving would remove. */
  saved: boolean;
  "data-testid"?: string;
}

/**
 * Stage 28 (decision 0096): what cleaning an HTML signature removes (live, from the preview) or
 * removed (after saving), from the core's report: elements, attributes, CSS properties, links and
 * images with their reason. Nothing when nothing was removed.
 */
export function HtmlSignatureNotes({ report, saved, "data-testid": testId }: HtmlSignatureNotesProps) {
  const { t } = useTranslation();
  if (!report || !hasRemovals(report)) return null;
  const names = (list: readonly string[]) => list.join(", ");
  return (
    <Notice
      tone="warning"
      title={t(saved ? "snippets.signatures.html.report.savedTitle" : "snippets.signatures.html.report.previewTitle")}
      {...(saved && { role: "status" as const })}
      {...(testId && { "data-testid": testId })}
    >
      <ul className="flex list-disc flex-col gap-1 ps-5 text-13">
        {report.removedElements.length > 0 && <li>{t("snippets.signatures.html.report.elements", { names: names(report.removedElements) })}</li>}
        {report.removedAttributes.length > 0 && (
          <li>{t("snippets.signatures.html.report.attributes", { names: names(report.removedAttributes) })}</li>
        )}
        {report.removedStyles.length > 0 && <li>{t("snippets.signatures.html.report.styles", { names: names(report.removedStyles) })}</li>}
        {report.removedLinks > 0 && <li>{t("snippets.signatures.html.report.links", { count: report.removedLinks })}</li>}
        {report.images.map((note) => (
          <ImageNote key={note.index} note={note} />
        ))}
      </ul>
    </Notice>
  );
}
