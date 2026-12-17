import { usePackageSettings } from "@/hooks/usePackageSettings.js";
import { useId } from "react";
import type { IExtensionsService } from "@ling/services";
import type { DesktopPackage } from "@ling/shared/extension-host";
import { Button } from "@/components/ui/button.js";
import { Switch } from "@/components/ui/switch.js";
import { Input } from "@/components/ui/input.js";
import { usePlatform } from "@/hooks/usePlatform.js";

export function PluginSettings({
  service,
  info,
  zh,
}: {
  service: IExtensionsService;
  info: DesktopPackage;
  zh: boolean;
}) {
  const platform = usePlatform();
  const prefix = useId();
  const { data, edits, status, change, save, retry, reportError } = usePackageSettings(
    service,
    info,
  );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      <fieldset
        disabled={!data || status === "saving" || status === "loading"}
        className="space-y-4"
      >
        {info.settings?.map((f) => {
          const value = Object.hasOwn(edits, f.key) ? edits[f.key] : data?.values[f.key];
          const secret = f.type === "secret" && data?.secrets.includes(f.key) && value !== null;
          const props = { id: prefix + "-" + f.key, "data-testid": "plugin-field-" + f.key };
          return (
            <div className="space-y-1.5" key={f.key}>
              <div className="flex items-center justify-between gap-3">
                <label className="font-medium" htmlFor={props.id}>
                  {f.label}
                  {f.required ? " *" : ""}
                </label>
                {f.type === "boolean" && (
                  <Switch
                    {...props}
                    checked={value === true}
                    onCheckedChange={(checked) => change(f.key, checked)}
                  />
                )}
              </div>
              {f.description && (
                <p className="text-ui-sm text-foreground-subtle">{f.description}</p>
              )}
              {f.type !== "boolean" && (
                <div className="flex items-center gap-2">
                  {f.type === "select" ? (
                    <select
                      {...props}
                      className="w-full rounded-md border border-border bg-surface px-2 py-1.5"
                      value={String(value ?? "")}
                      required={f.required}
                      onChange={(e) => change(f.key, e.target.value || null)}
                    >
                      <option value="">{zh ? "请选择" : "Select"}</option>
                      {f.options?.map((o) => (
                        <option key={o}>{o}</option>
                      ))}
                    </select>
                  ) : (
                    <Input
                      {...props}
                      type={
                        f.type === "secret" ? "password" : f.type === "number" ? "number" : "text"
                      }
                      autoComplete={f.type === "secret" ? "new-password" : "off"}
                      min={f.min}
                      max={f.max}
                      step={f.type === "number" ? "any" : undefined}
                      required={f.required && !secret}
                      value={String(value ?? "")}
                      placeholder={
                        secret ? (zh ? "已保存，留空不变" : "Saved. Leave blank to keep") : ""
                      }
                      onChange={(e) =>
                        change(
                          f.key,
                          f.type === "number"
                            ? e.target.value
                              ? e.target.valueAsNumber
                              : null
                            : e.target.value,
                        )
                      }
                    />
                  )}
                  {secret && !f.required && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => change(f.key, null)}
                    >
                      {zh ? "清除" : "Clear"}
                    </Button>
                  )}
                  {(f.type === "file" || f.type === "directory") && (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={async () => {
                        try {
                          const path = await (f.type === "file"
                            ? platform.selectFile()
                            : platform.selectDirectory());
                          if (path) change(f.key, path);
                        } catch {
                          reportError();
                        }
                      }}
                    >
                      {zh ? "选择" : "Browse"}
                    </Button>
                  )}
                </div>
              )}
            </div>
          );
        })}
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" data-testid="plugin-save">
            {zh ? "保存" : "Save"}
          </Button>
          {status === "saved" && (
            <span role="status" data-testid="plugin-saved">
              {zh ? "已保存" : "Saved"}
            </span>
          )}
        </div>
      </fieldset>
      {status === "error" && (
        <div role="alert" className="mt-2">
          {zh
            ? "配置读写失败，请检查填写内容或重新加载。"
            : "Check your values or reload the settings."}
          <Button type="button" size="sm" variant="ghost" onClick={retry}>
            {zh ? "重新加载" : "Reload"}
          </Button>
        </div>
      )}
    </form>
  );
}
