import { useEffect, useState } from "react";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { toast } from "@/components/ui/toast.js";
import { useConfirmDialog } from "@/hooks/useConfirmDialog.js";
import {
  Select,
  SelectContent,
  SelectRichItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.js";
import { SettingsRow } from "@/settings/SettingsPageParts.js";
import type { BuiltinPageProps } from "./registry.js";

const modes = ["readonly", "workspace", "full"] as const;

export function PiSandboxPage({ isWindowsDesktop }: BuiltinPageProps) {
  const services = useBaseWorkspaceServices();
  const { settings, update, loading } = useSettings({ services });
  const { intl } = useLingIntl();
  const confirm = useConfirmDialog();
  const [saving, setSaving] = useState(false);
  const { lingAgentService } = services;
  const [issue, setIssue] = useState<string>();
  useEffect(() => {
    if (!isWindowsDesktop) return;
    let active = true;
    setIssue(undefined);
    void lingAgentService
      .checkPiSandbox()
      .catch(() => ["failed"])
      .then((issues) => {
        if (active) setIssue(issues[0] ?? "");
      });
    return () => {
      active = false;
    };
  }, [isWindowsDesktop, lingAgentService]);
  const checking = Boolean(isWindowsDesktop && issue === undefined);
  const unavailable = checking || Boolean(issue);
  if (!settings)
    return (
      <p>{intl.formatMessage({ id: loading ? "common.loading" : "extensions.desktop.failed" })}</p>
    );
  const label = intl.formatMessage({ id: "settings.piSandbox.mode" });
  const mode = !settings.piSandbox?.enabled
    ? "full"
    : settings.piSandbox.readOnly
      ? "readonly"
      : "workspace";
  async function change(next: string) {
    const value = modes.find((option) => option === next);
    if (!value || saving || value === mode || (unavailable && value !== "full")) return;
    setSaving(true);
    try {
      if (
        value === "full" &&
        !(await confirm({
          title: intl.formatMessage({ id: "settings.piSandbox.fullTitle" }),
          description: intl.formatMessage({ id: "settings.piSandbox.fullWarning" }),
          confirmLabel: intl.formatMessage({ id: "settings.piSandbox.full" }),
          confirmVariant: "destructive",
        }))
      )
        return;
      await update({ piSandbox: { enabled: value !== "full", readOnly: value === "readonly" } });
      if (value !== "full" && !isWindowsDesktop) {
        const issues = await lingAgentService.checkPiSandbox().catch(() => ["failed"]);
        if (issues.length)
          toast(intl.formatMessage({ id: "settings.piSandbox.issue." + issues[0] }), {
            variant: "warning",
          });
      }
    } catch {
      toast(intl.formatMessage({ id: "extensions.desktop.failed" }), { variant: "warning" });
    } finally {
      setSaving(false);
    }
  }
  let hint = isWindowsDesktop ? "settings.piSandbox.windowsHint" : "settings.piSandbox.hint";
  if (checking) hint = "common.loading";
  if (issue) hint = "settings.piSandbox.issue." + issue;
  return (
    <SettingsRow
      searchId="settings.piSandbox.mode"
      label={label}
      description={intl.formatMessage({ id: hint })}
      control={
        <Select disabled={saving} value={mode} onValueChange={(value) => void change(value)}>
          <SelectTrigger
            variant="outline"
            aria-label={label}
            data-testid="pi-sandbox-mode"
            aria-busy={checking}
            data-mode={mode}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end" className="w-80">
            {modes.map((value) => (
              <SelectRichItem
                key={value}
                disabled={unavailable && value !== "full"}
                value={value}
                data-testid={"pi-sandbox-" + value}
                title={intl.formatMessage({ id: "settings.piSandbox." + value })}
                description={intl.formatMessage({
                  id: "settings.piSandbox." + value + ".description",
                })}
              />
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}
