import type { IExtensionsService } from "@ling/services";
import type { DesktopPackageChoice } from "@ling/shared/extension-host";
import { piWebSearchConfigSchema } from "@ling/shared";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import {
  Select,
  SelectContent,
  SelectRichItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select.js";
import { usePackageSettings } from "@/hooks/usePackageSettings.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import { SettingsRow } from "@/settings/SettingsPageParts.js";
import { useExtensionsService } from "../adapters/useExtensionSlots.js";
import { useBuiltinPlugins } from "./registry.js";

export function WebSearchPage() {
  const service = useExtensionsService();
  const plugin = useBuiltinPlugins()?.find(
    (item) => item.pluginId === "builtin-web-search" && item.enabled,
  );
  return service && plugin ? (
    <SearchForm key={plugin.fingerprint} service={service} plugin={plugin} />
  ) : null;
}

function SearchForm({
  service,
  plugin,
}: {
  service: IExtensionsService;
  plugin: DesktopPackageChoice;
}) {
  const { intl } = useLingIntl();
  const msg = (suffix: string) => intl.formatMessage({ id: "settings.webSearch." + suffix });
  const { data, edits, status, change, save, retry } = usePackageSettings(service, plugin);
  const strategy = String(edits.strategy ?? data?.values.strategy ?? "auto");
  const saved = data?.secrets.includes("exaApiKey");
  const removing = edits.exaApiKey === null;
  const busy = status === "loading" || status === "saving";
  return (
    <form
      data-testid="builtin-web-search-page"
      onSubmit={(e) => {
        e.preventDefault();
        if (!busy) void save();
      }}
    >
      {data ? (
        <fieldset className="min-w-0" disabled={busy}>
          <SettingsRow
            searchId="settings.webSearch.strategy"
            label={msg("strategy")}
            description={msg(strategy + "Hint")}
            controlLayout="wide"
            control={
              <Select
                disabled={busy}
                value={strategy}
                onValueChange={(value) => change("strategy", value)}
              >
                <SelectTrigger
                  aria-label={msg("strategy")}
                  className="w-full"
                  size="lg"
                  data-testid="web-search-strategy"
                  data-strategy={strategy}
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  align="end"
                  className="w-80 max-w-[calc(100vw-2rem)]"
                >
                  {piWebSearchConfigSchema.shape.strategy.unwrap().options.map((value) => (
                    <SelectRichItem
                      key={value}
                      value={value}
                      data-testid={"web-search-" + value}
                      title={msg(value)}
                      description={msg(value + "Hint")}
                    />
                  ))}
                </SelectContent>
              </Select>
            }
          />
          <SettingsRow
            searchId="settings.webSearch.key"
            label={msg("key")}
            description={msg("keyHint")}
            controlLayout="wide"
            control={
              <>
                <Input
                  aria-label={msg("key")}
                  data-testid="web-search-key"
                  type="password"
                  autoComplete="new-password"
                  className="min-w-0 flex-1"
                  size="lg"
                  maxLength={512}
                  pattern="[!-~]+"
                  disabled={removing}
                  value={String(edits.exaApiKey ?? "")}
                  onChange={(e) => change("exaApiKey", e.target.value.trim())}
                  placeholder={msg(removing ? "removing" : saved ? "keySaved" : "keyPlaceholder")}
                />
                {saved && (
                  <Button
                    type="button"
                    variant="ghost"
                    data-testid="web-search-clear"
                    onClick={() => change("exaApiKey", removing ? "" : null)}
                  >
                    {msg(removing ? "undo" : "clear")}
                  </Button>
                )}
              </>
            }
          />
          <div className="mt-2 flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            <p className="min-w-40 flex-1 text-ui-caption text-foreground-subtle">{msg("scope")}</p>
            {status === "saved" && (
              <span
                role="status"
                data-testid="web-search-saved"
                className="text-ui-caption text-foreground-subtle"
              >
                {msg("saved")}
              </span>
            )}
            <Button
              type="submit"
              data-testid="web-search-save"
              disabled={busy || !Object.keys(edits).length}
            >
              {intl.formatMessage({ id: "common.save" })}
            </Button>
          </div>
        </fieldset>
      ) : busy ? (
        <p role="status">{intl.formatMessage({ id: "common.loading" })}</p>
      ) : null}
      {status === "error" && (
        <div
          role="alert"
          className="mt-3 flex flex-wrap items-center gap-2 text-ui-caption text-destructive"
        >
          {msg("error")}
          <Button type="button" variant="outline" onClick={retry}>
            {msg("reload")}
          </Button>
        </div>
      )}
    </form>
  );
}
