import { AlertTriangle } from "lucide-react";
import { useLingIntl } from "@/i18n/IntlProvider.js";

export function UsageStatsErrorNotice() {
  const { intl } = useLingIntl();
  return (
    <div role="alert" className="flex min-w-0 items-center gap-1.5 text-ui-base text-destructive">
      <AlertTriangle className="size-3 shrink-0" aria-hidden="true" />
      {intl.formatMessage({ id: "usage.error.stats.generic" })}
    </div>
  );
}
