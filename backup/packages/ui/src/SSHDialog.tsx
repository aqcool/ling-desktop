import { RemoteConnectionSelection } from "@/remote-connection/RemoteConnectionSelection.js";
import { usePublishRemoteConnectionProgress } from "@/remote-connection-flow/ui/RemoteConnectionProgress.js";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { VariantProps } from "class-variance-authority";
import {
  TID_SSH_CONFIG_IMPORT,
  TID_SSH_CONNECT_TRIGGER,
  TID_SSH_DIALOG,
  TID_SSH_ERROR,
  TID_SSH_SUCCESS,
} from "@ling/shared/test-ids";
import { SshConfigAliasPicker } from "@/RemoteConnectionFields.js";
import { cn } from "@/components/lib/utils.js";
import { AlertTriangleIcon, ImportIcon } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button.js";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog.js";
import { useLingIntl } from "@/i18n/IntlProvider.js";
import {
  useRemoteConnectionFlow,
  type RemoteConnectionFlowOptions,
} from "@/remote-connection-flow/index.js";
import {
  RemoteConnectionConnectingStep,
  RemoteConnectionDirectoryStep,
  RemoteConnectionSettingsStep,
} from "@/RemoteConnectionDialogContent.js";
import { RemoteConnectionWizardHeader } from "@/RemoteConnectionWizardChrome.js";

interface RemoteConnectionDialogProps extends RemoteConnectionFlowOptions {
  trigger?: ReactNode;
  triggerVariant?: VariantProps<typeof buttonVariants>["variant"];
  triggerSize?: VariantProps<typeof buttonVariants>["size"];
  triggerClassName?: string;
  hideTriggerWhenClosed?: boolean;
  allowBackground?: boolean;
}

export function RemoteConnectionDialog(props: RemoteConnectionDialogProps) {
  const {
    trigger,
    triggerVariant = "outline",
    triggerSize = "sm",
    triggerClassName,
    hideTriggerWhenClosed = false,
    allowBackground = true,
  } = props;
  const { intl } = useLingIntl();
  const flow = useRemoteConnectionFlow(props);
  const { open, currentStep, error, handleOpenChange } = flow;
  usePublishRemoteConnectionProgress(flow.minimizedProgress);
  const [aliasFocusToken, setAliasFocusToken] = useState(0);
  const form = flow.settingsStep;
  const compact = currentStep === "settings" && form.addingDevice;
  const screenRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    // 优先保留凭据等待点主动聚焦的字段；否则焦点随新屏移动。
    if (screenRef.current?.contains(document.activeElement)) return;
    screenRef.current
      ?.querySelector<HTMLElement>('input:not(:disabled), button:not(:disabled), [tabindex="0"]')
      ?.focus();
  }, [open, currentStep]);

  return (
    <>
      {!hideTriggerWhenClosed ? (
        <Button
          type="button"
          variant={triggerVariant}
          size={triggerSize}
          onClick={() => flow.handleOpenChange(true)}
          data-testid={TID_SSH_CONNECT_TRIGGER}
          className={triggerClassName}
        >
          {trigger ?? intl.formatMessage({ id: "remote.trigger" })}
        </Button>
      ) : null}
      <Dialog open={open} onOpenChange={handleOpenChange}>
        {/* 固定表单上边缘，切换认证方式只向下伸缩，短窗口留出底部操作区。 */}
        <DialogContent
          showCloseButton={false}
          className={cn(
            "flex w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-2xl p-0",
            compact
              ? "[--form-top:clamp(1rem,50dvh-14rem,24dvh)] top-(--form-top) max-h-[calc(100dvh-var(--form-top)-1rem)] max-w-lg translate-y-0"
              : "top-[10vh] max-h-[calc(90dvh-1rem)] max-w-2xl translate-y-0",
          )}
        >
          <div data-testid={TID_SSH_DIALOG} className="flex min-h-0 flex-col overflow-hidden">
            <div
              className={cn(
                "flex min-w-0 flex-1 flex-col gap-3 overflow-hidden p-4",
                compact ? "sm:px-5" : "sm:gap-4 sm:p-6",
              )}
            >
              <DialogHeader className={cn("space-y-2", compact && "border-b border-border pb-3")}>
                <RemoteConnectionWizardHeader
                  {...flow.header}
                  actions={
                    compact && form.kind === "ssh" ? (
                      <SshConfigAliasPicker
                        mode="import"
                        aliases={form.sshConfigAliases}
                        selectedAlias={form.selectedSshConfigAlias}
                        importError={form.sshConfigAliasesError}
                        onApply={(option) => {
                          form.onApplySshConfigAlias(option);
                          setAliasFocusToken((token) => token + 1);
                        }}
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          disabled={form.loading || form.sshConfigAliasesLoading}
                          aria-label={intl.formatMessage({ id: "ssh.importFromConfig" })}
                          title={intl.formatMessage({ id: "ssh.importFromConfig" })}
                          data-testid={TID_SSH_CONFIG_IMPORT}
                          className="text-ui-caption text-foreground-subtle hover:text-foreground"
                        >
                          <ImportIcon className="size-3.5" />
                          <span className="max-[380px]:hidden">
                            {intl.formatMessage({ id: "ssh.importAction" })}
                          </span>
                        </Button>
                      </SshConfigAliasPicker>
                    ) : null
                  }
                  onMinimize={allowBackground ? flow.header.onMinimize : undefined}
                />
              </DialogHeader>

              {error && currentStep !== "connecting" ? (
                <div
                  data-testid={TID_SSH_ERROR}
                  // 远程连接的错误提示以前直接拼接颜色 token，和全局状态反馈样式不一致。
                  // 这里统一改成 destructive 语义色对，避免 SSH/Docker 两种模式出现不同的错误视觉。
                  className="flex items-start gap-3 rounded-md bg-destructive-surface px-3 py-3 text-ui-sm text-destructive-surface-foreground"
                >
                  <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" />
                  {error}
                </div>
              ) : null}

              <div ref={screenRef} className="flex w-full min-h-0 flex-col">
                {currentStep === "device" ? (
                  <RemoteConnectionSelection {...flow.selectionStep} />
                ) : null}

                {currentStep === "settings" ? (
                  <RemoteConnectionSettingsStep {...form} aliasFocusToken={aliasFocusToken} />
                ) : null}

                {currentStep === "connecting" ? (
                  <RemoteConnectionConnectingStep
                    {...flow.connectingStep}
                    onMinimize={allowBackground ? flow.connectingStep.onMinimize : undefined}
                  />
                ) : null}

                {currentStep === "directory" ? (
                  <div data-testid={TID_SSH_SUCCESS} className="flex min-h-0 flex-col">
                    <RemoteConnectionDirectoryStep {...flow.directoryStep} />
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}

export const SSHDialog = RemoteConnectionDialog;
