import { useState } from "react";
import { APPLICATION_ICONS, type ApplicationIcon } from "@ling/shared";
import { applicationIconUrls } from "@/applicationIcons.js";
import { cn } from "@/components/lib/utils.js";
import { toast } from "@/components/ui/toast.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { SettingsRow } from "@/settings/SettingsPageParts.js";

export function ApplicationIconSetting({
  value = APPLICATION_ICONS[0],
  onChange,
}: {
  value?: ApplicationIcon;
  onChange: (icon: ApplicationIcon) => Promise<void>;
}) {
  const { intl } = useLingIntl();
  const [saving, setSaving] = useState(false);
  const label = intl.formatMessage({ id: "settings.applicationIcon" });
  const name = (icon: ApplicationIcon) =>
    intl.formatMessage({ id: `settings.applicationIcon.${icon}` });

  async function select(icon: ApplicationIcon) {
    if (saving || icon === value) return;
    setSaving(true);
    try {
      await onChange(icon);
    } catch {
      toast(intl.formatMessage({ id: "settings.applicationIcon.error" }));
    } finally {
      setSaving(false);
    }
  }

  return (
    <SettingsRow
      searchId="settings.applicationIcon"
      label={label}
      description={name(value)}
      controlLayout="wide"
      control={
        <div
          role="group"
          aria-label={label}
          className="grid w-full max-w-[280px] grid-cols-4 gap-2"
        >
          {APPLICATION_ICONS.map((icon) => (
            <button
              key={icon}
              type="button"
              data-application-icon={icon}
              title={name(icon)}
              aria-label={name(icon)}
              aria-pressed={value === icon}
              disabled={saving}
              onClick={() => void select(icon)}
              className={cn(
                "aspect-square rounded-xl border-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
                value === icon
                  ? "border-foreground bg-accent"
                  : "border-transparent hover:bg-accent",
              )}
            >
              <img className="size-full" src={applicationIconUrls[icon]} alt="" draggable={false} />
            </button>
          ))}
        </div>
      }
    />
  );
}
