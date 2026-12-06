import { FileCode, Moon } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button";
import { ErrorNotice } from "../../components/ErrorNotice";
import type { HtmlSignatureReport, MailScheme, SignatureId } from "../../services/ipc";
import { HtmlSignatureNotes } from "./HtmlSignatureNotes";
import { useHtmlSignaturePreview } from "./queries";
import { SignatureFrame } from "./SignatureFrame";

/** The preview follows the source this long after the last key. */
export const HTML_SIGNATURE_PREVIEW_DELAY_MS = 300;

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebounced(value);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [value, delayMs]);
  return debounced;
}

interface HtmlSignatureSourceProps {
  /** The signature being edited (its own images show in the preview), null before the first save. */
  signatureId: SignatureId | null;
  source: string;
  onChange: (source: string) => void;
  onImport: () => void;
  busy: boolean;
  /** What the last save removed, until the source changes. */
  savedReport: HtmlSignatureReport | null;
}

/**
 * Stage 28 (decision 0096): the HTML kind of the signature editor. The source in a plain
 * monospace field (no editor of its own), "Import HTML file…", and a live preview below it,
 * rendered by the core like a mail and shown in the mail frame's sandbox, light or as the app
 * adapts it in the dark theme. Under the preview: what cleaning removes, the images it would
 * load from the web, and whether it keeps colours of its own.
 */
export function HtmlSignatureSource({ signatureId, source, onChange, onImport, busy, savedReport }: HtmlSignatureSourceProps) {
  const { t } = useTranslation();
  const fieldId = useId();
  const hintId = useId();
  const previewHeadingId = useId();
  const [scheme, setScheme] = useState<MailScheme>("light");
  const debounced = useDebouncedValue(source, HTML_SIGNATURE_PREVIEW_DELAY_MS);
  const preview = useHtmlSignaturePreview(signatureId, debounced, scheme);
  const empty = debounced.trim() === "";
  const data = empty ? undefined : preview.data;
  const hosts = data?.remoteHosts ?? [];

  return (
    <div className="flex flex-col gap-3" data-testid="signature-html">
      <div className="flex flex-col gap-1">
        <label htmlFor={fieldId} className="text-13 font-medium text-primary">
          {t("snippets.signatures.html.source")}
        </label>
        <textarea
          id={fieldId}
          value={source}
          rows={12}
          disabled={busy}
          spellCheck={false}
          autoCapitalize="off"
          autoCorrect="off"
          aria-describedby={hintId}
          onChange={(event) => {
            onChange(event.target.value);
          }}
          className="min-h-(--ui-picker-list-height) w-full resize-y rounded-control border border-border-strong bg-surface px-3 py-2 font-mono text-12 text-primary"
          data-testid="signature-html-source"
        />
        <p id={hintId} className="text-12 text-secondary">
          {t("snippets.signatures.html.sourceHint")}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button variant="secondary" disabled={busy} onClick={onImport} data-testid="signature-html-import">
          <FileCode aria-hidden className="size-(--ui-icon-small)" strokeWidth={1.75} />
          {t("snippets.signatures.html.import")}
        </Button>
        <p className="text-12 text-tertiary">{t("snippets.signatures.html.dropHint")}</p>
      </div>
      <p className="text-12 text-secondary">{t("snippets.signatures.html.imageLimits")}</p>
      <section aria-labelledby={previewHeadingId} className="flex flex-col gap-2" data-testid="signature-html-preview">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 id={previewHeadingId} className="text-13 font-medium text-primary">
            {t("snippets.signatures.html.preview")}
          </h4>
          <button
            type="button"
            aria-pressed={scheme === "dark"}
            onClick={() => {
              setScheme((current) => (current === "dark" ? "light" : "dark"));
            }}
            className="inline-flex h-6 items-center gap-1 rounded-control px-2 text-12 font-medium text-tertiary transition-colors hover:text-primary aria-pressed:bg-badge aria-pressed:text-primary"
            data-testid="signature-html-dark"
          >
            <Moon aria-hidden className="size-(--ui-icon-small)" strokeWidth={1.75} />
            {t("snippets.signatures.html.dark")}
          </button>
        </div>
        {data ? (
          <div className="rounded-control border border-border">
            <SignatureFrame srcdoc={data.srcdoc} colors={data.colors} title={t("snippets.signatures.html.previewFrame")} data-testid="signature-html-frame" />
          </div>
        ) : (
          !preview.isError && (
            <p className="rounded-control border border-dashed border-border px-3 py-4 text-13 text-secondary" data-testid="signature-html-preview-empty">
              {t("snippets.signatures.html.previewEmpty")}
            </p>
          )
        )}
        {!empty && preview.isError && (
          <ErrorNotice
            context={t("snippets.signatures.html.previewFailed")}
            error={preview.error}
            onRetry={() => void preview.refetch()}
            data-testid="signature-html-preview-error"
          />
        )}
        {hosts.length > 0 && (
          <p className="text-12 text-secondary" data-testid="signature-html-remote">
            {t("snippets.signatures.html.remoteNote", { count: data?.remoteImages.length ?? hosts.length, hosts: hosts.join(", ") })}
          </p>
        )}
        {data?.report.hasColors && (
          <p className="text-12 text-secondary" data-testid="signature-html-colors">
            {t("snippets.signatures.html.colors")}
          </p>
        )}
      </section>
      {savedReport ? (
        <HtmlSignatureNotes report={savedReport} saved data-testid="signature-html-report" />
      ) : (
        <HtmlSignatureNotes report={data?.report ?? null} saved={false} data-testid="signature-html-report" />
      )}
    </div>
  );
}
