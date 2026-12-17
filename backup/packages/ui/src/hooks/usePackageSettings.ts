import { useEffect, useState } from "react";
import type { IExtensionsService } from "@ling/services";
import type { DesktopPackage, PackageSettings, PackageSave } from "@ling/shared/extension-host";

export function usePackageSettings(
  service: IExtensionsService,
  info: Pick<DesktopPackage, "pluginId" | "fingerprint" | "settings">,
) {
  const { pluginId, fingerprint } = info;
  const [data, setData] = useState<PackageSettings>();
  const [edits, setEdits] = useState<PackageSave["values"]>({});
  const [status, setStatus] = useState<"loading" | "ready" | "saving" | "saved" | "error">(
    "loading",
  );
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let live = true;
    void service
      .getPackageSettings({ pluginId, fingerprint })
      .then((result) => {
        if (live) {
          setData(result);
          setEdits({});
          setStatus("ready");
        }
      })
      .catch(() => {
        if (live) setStatus("error");
      });
    return () => {
      live = false;
    };
  }, [service, pluginId, fingerprint, reload]);
  function change(key: string, value: PackageSave["values"][string]) {
    setEdits((prev) => ({ ...prev, [key]: value }));
    setStatus("ready");
  }
  async function save() {
    if (!data) return;
    setStatus("saving");
    try {
      const result = await service.savePackageSettings({
        pluginId,
        fingerprint,
        revision: data.revision,
        values: {
          ...Object.fromEntries(
            (info.settings ?? [])
              .filter((f) => f.type === "boolean" && f.required && data.values[f.key] === undefined)
              .map((f) => [f.key, false]),
          ),
          ...edits,
        },
      });
      setData(result);
      setEdits({});
      setStatus("saved");
    } catch {
      setStatus("error");
    }
  }
  function retry() {
    setStatus("loading");
    setReload((n) => n + 1);
  }
  return { data, edits, status, change, save, retry, reportError: () => setStatus("error") };
}
