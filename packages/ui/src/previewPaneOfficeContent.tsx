import type { FileBinaryPreview } from "@ling/shared";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import type { OfficeFilePreviewKind } from "@/lib/officeFilePreview.js";

export function PreviewPaneOfficeContent({
  error,
}: {
  error: string | null;
  kind: OfficeFilePreviewKind;
  loading: boolean;
  onOpenBrowserUrl?: (url: string) => void;
  preview: FileBinaryPreview | null;
  resolvedTheme: "light" | "dark";
  sourcePath: string;
}) {
  const { intl } = useLingIntl();
  const message = error ?? intl.formatMessage({ id: "codeViewer.officeUnavailable" });
  return (
    <div className="p-3 text-ui-base text-foreground-subtle" role="alert">
      {message}
    </div>
  );
}
