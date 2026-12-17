import { useState } from "react";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import {
  defaultPermissionOptions,
  readPiDefaultPermission,
  savePiDefaultPermission,
} from "@/lib/piPermissions.js";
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

export function PiPermissionsPage() {
  const { intl } = useLingIntl();
  const confirm = useConfirmDialog();
  const [mode, setMode] = useState(readPiDefaultPermission);
  const label = intl.formatMessage({ id: "settings.piPermissions.default" });
  async function change(next: string) {
    const value = defaultPermissionOptions.find((option) => option === next);
    if (!value || value === mode) return;
    if (
      value === "yolo" &&
      !(await confirm({
        title: intl.formatMessage({ id: "settings.piPermissions.neverTitle" }),
        description: intl.formatMessage({ id: "settings.piPermissions.warning" }),
        confirmLabel: intl.formatMessage({ id: "chat.pi.permission.yolo" }),
        confirmVariant: "destructive",
      }))
    )
      return;
    const saved = savePiDefaultPermission(value);
    if (saved !== value)
      toast(intl.formatMessage({ id: "extensions.desktop.failed" }), { variant: "warning" });
    setMode(saved);
  }
  return (
    <SettingsRow
      searchId="settings.piPermissions.default"
      label={label}
      description={intl.formatMessage({ id: "settings.piPermissions.hint" })}
      control={
        <Select value={mode} onValueChange={(value) => void change(value)}>
          <SelectTrigger
            variant="outline"
            aria-label={label}
            data-testid="pi-approval-mode"
            data-mode={mode}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent position="popper" align="end" className="w-80">
            {defaultPermissionOptions.map((value) => (
              <SelectRichItem
                key={value}
                value={value}
                data-testid={"pi-default-" + value}
                title={intl.formatMessage({ id: "chat.pi.permission." + value })}
                description={intl.formatMessage({
                  id: "chat.pi.permission." + value + ".description",
                })}
              />
            ))}
          </SelectContent>
        </Select>
      }
    />
  );
}
