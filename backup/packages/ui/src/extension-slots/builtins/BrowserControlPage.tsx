import { useLingIntl } from "@/i18n/IntlProvider.js";
import { useBaseWorkspaceServices } from "@/hooks/useWorkspaceServices.js";
import { useSettings } from "@/hooks/useSettingService.js";
import { toast } from "@/components/ui/toast.js";
import { BrowserSettingsSection } from "@/settings/BrowserSettingsSection.js";
import type { BuiltinPageProps } from "./registry.js";

export function BrowserControlPage({ isWindowsDesktop }: BuiltinPageProps) {
  const { intl } = useLingIntl();
  const { settings, update } = useSettings({ services: useBaseWorkspaceServices() });
  return (
    <div data-testid="builtin-browser-control-page">
      <BrowserSettingsSection
        isDesktop
        isWindowsDesktop={isWindowsDesktop}
        embeddedBrowserAllowInsecureCertificates={
          settings?.embeddedBrowserAllowInsecureCertificates
        }
        onEmbeddedBrowserAllowInsecureCertificatesChange={async (enabled) => {
          await update({ embeddedBrowserAllowInsecureCertificates: enabled });
          toast(
            intl.formatMessage({
              id: "settings.embeddedBrowserAllowInsecureCertificatesSavedHint",
            }),
          );
        }}
      />
    </div>
  );
}
