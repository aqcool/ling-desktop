import { useConfirmDialogStore } from "@/store/confirmDialogStore.js";
import { useState, useCallback } from "react";
import { Download } from "lucide-react";
import type { PiPackageScope } from "@ling/services";
import { Button } from "@/components/ui/button.js";
import { Input } from "@/components/ui/input.js";
import { Spinner } from "@/components/ui/spinner.js";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog.js";

function trustNotice(zh: boolean) {
  return zh
    ? "插件可按当前用户权限读写文件、联网和运行命令。仅安装可信插件。"
    : "Plugins can read and write files, access the network, and run commands as your user. Install only trusted plugins.";
}

export function usePackageTrust(zh: boolean) {
  const confirm = useConfirmDialogStore((s) => s.requestConfirmation);
  return useCallback(
    (source: string, update = false) =>
      confirm({
        title: update
          ? zh
            ? "更新插件？"
            : "Update plugins?"
          : zh
            ? "安装插件？"
            : "Install plugin?",
        description: source + "\n" + trustNotice(zh),
        confirmLabel: update ? (zh ? "更新" : "Update") : zh ? "信任并安装" : "Trust and install",
      }),
    [confirm, zh],
  );
}

export function InstallPackageDialog({
  zh,
  normalizedWorkspace,
  busySource,
  handleInstall,
  setManualDialogOpen,
}: {
  zh: boolean;
  normalizedWorkspace?: string;
  busySource: string | null;
  handleInstall: (source: string, scope: PiPackageScope) => Promise<void>;
  setManualDialogOpen: (open: boolean) => void;
}) {
  const [manualSource, setManualSource] = useState("");
  const [installScope, setInstallScope] = useState<PiPackageScope>("user");

  return (
    <Dialog open onOpenChange={setManualDialogOpen}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{zh ? "安装 Pi 包源" : "Install Pi Package Source"}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4 pt-2">
          <div className="space-y-1.5">
            <label className="text-ui-sm font-medium text-foreground">
              {zh ? "包源地址（npm / git / 本地路径）" : "Source (npm / git / local path)"}
            </label>
            <Input
              value={manualSource}
              onChange={(e) => setManualSource(e.target.value)}
              placeholder="npm:@example/pi-tools  or  git:github.com/user/repo"
            />
          </div>

          <div className="space-y-1.5">
            <span className="text-ui-sm font-medium text-foreground">
              {zh ? "安装范围" : "Scope"}
            </span>
            <div className="flex gap-2">
              <Button
                type="button"
                size="sm"
                variant={installScope === "user" ? "default" : "outline"}
                onClick={() => setInstallScope("user")}
              >
                {zh ? "个人 (~/.pi/agent)" : "User (~/.pi/agent)"}
              </Button>
              {normalizedWorkspace ? (
                <Button
                  type="button"
                  size="sm"
                  variant={installScope === "project" ? "default" : "outline"}
                  onClick={() => setInstallScope("project")}
                >
                  {zh ? "当前项目 (.pi)" : "Project (.pi)"}
                </Button>
              ) : null}
            </div>
          </div>

          <p className="text-ui-sm text-foreground-subtle">{trustNotice(zh)}</p>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setManualDialogOpen(false)}
            >
              {zh ? "取消" : "Cancel"}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={!manualSource.trim() || busySource !== null}
              onClick={() => void handleInstall(manualSource, installScope)}
            >
              {busySource ? <Spinner className="size-3.5" /> : <Download className="size-3.5" />}
              {zh ? "信任并安装" : "Trust and install"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
