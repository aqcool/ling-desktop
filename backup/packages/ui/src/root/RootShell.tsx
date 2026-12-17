import type { ApplicationIcon } from "@ling/shared";
import { applicationIconUrls, startupIconUrl } from "@/applicationIcons.js";
import { ApplicationIconContext } from "./RootStartupLoading.js";
import type { ReactNode } from "react";
import { AlertDialogHost } from "@/AlertDialogHost.js";
import { ConfirmDialogHost } from "@/ConfirmDialog.js";
import { PluginUiBackgroundHost, PluginUiFollowUpDialogHost } from "@/plugin-ui/index.js";

export function RootShell({
  children,
  applicationIcon,
}: {
  children: ReactNode;
  applicationIcon?: ApplicationIcon;
}) {
  // Web 远控在手机浏览器里不能用固定 100vh，
  // 地址栏收放会让底部输入区被裁到视口外；根节点改用动态视口高度。
  return (
    <div className="relative h-dvh">
      <ApplicationIconContext.Provider
        value={applicationIcon ? applicationIconUrls[applicationIcon] : startupIconUrl}
      >
        {children}
      </ApplicationIconContext.Provider>
      <AlertDialogHost />
      <ConfirmDialogHost />
      <PluginUiFollowUpDialogHost />
      <PluginUiBackgroundHost />
    </div>
  );
}
