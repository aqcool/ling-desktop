/**
 * @author: @kokonutui
 * @description: AI Upload
 * @version: 1.0.0
 * @date: 2026-11-28
 * @license: MIT
 * @website: https://kokonutui.com
 * @github: https://github.com/kokonut-labs/kokonutui
 */

import { type ReactNode } from "react";
import { FileUp, FolderOpen, Check, RotateCw, X, FileText, AlertCircle } from "lucide-react";
import { useZCodeIntl } from "@/i18n/IntlProvider.js";
import { AnimatePresence, motion } from "motion/react";
import { AttachmentProgress } from "./ai-attachment.js";

export default function AIUpload({
  workspace,
  children,
}: {
  workspace: boolean;
  children: ReactNode;
}) {
  const Icon = workspace ? FolderOpen : FileUp;
  return (
    <div
      className="pointer-events-none absolute inset-0 z-50 grid place-items-center bg-background/65 p-3 backdrop-blur-sm"
      data-kokonut-upload=""
    >
      <div className="flex max-w-full flex-col items-center gap-2 rounded-2xl border border-dashed border-input-border-focused bg-card/95 px-6 py-5 text-center text-ui-base font-medium text-foreground shadow-sm motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95">
        <Icon className="size-6 shrink-0" aria-hidden="true" />
        <span>{children}</span>
      </div>
    </div>
  );
}

export interface UploadEntry {
  id: string;
  filename: string;
  uploadStatus?: string;
  uploadProgress?: number;
  uploadError?: string | null;
  showComplete?: boolean;
}
export function UploadList({
  files,
  onRemove,
  onRetry,
  testIds,
}: {
  testIds?: (id: string) => { row: string; progress: string; retry: string };
  files: readonly UploadEntry[];
  onRemove: (id: string) => void;
  onRetry: (id: string) => void;
}) {
  const zh = useZCodeIntl().locale.startsWith("zh");
  return (
    <div className="grid w-full min-w-0 gap-1.5" aria-live="polite">
      <AnimatePresence initial={false}>
        {files.map((file) => {
          const failed = file.uploadStatus === "failed",
            done = file.uploadStatus === "ready",
            pct = file.uploadProgress ?? 0;
          const Icon = failed ? AlertCircle : done ? Check : FileText;
          return (
            <motion.div
              layout="position"
              key={file.id}
              data-testid={testIds?.(file.id).row}
              data-upload-status={file.uploadStatus}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, height: 0 }}
              className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-card px-3 py-2 text-ui-sm"
            >
              <Icon
                className={
                  failed ? "size-4 text-destructive" : done ? "size-4 text-emerald-500" : "size-4"
                }
              />
              <div
                data-testid={testIds?.(file.id).progress}
                className="flex min-w-0 flex-1 flex-col gap-1"
              >
                <span className="truncate" title={file.filename}>
                  {file.filename}
                </span>
                {failed ? (
                  <span role="alert" className="break-words text-destructive">
                    {file.uploadError || (zh ? "上传失败" : "Upload failed")}
                  </span>
                ) : (
                  <AttachmentProgress progress={pct} done={done} />
                )}
              </div>
              {failed ? (
                <button
                  type="button"
                  className="flex items-center gap-1"
                  data-testid={testIds?.(file.id).retry}
                  onClick={() => onRetry(file.id)}
                >
                  <RotateCw className="size-3" />
                  {zh ? "重试" : "Retry"}
                </button>
              ) : (
                <span className="tabular-nums">
                  {done
                    ? zh
                      ? "完成"
                      : "Ready"
                    : file.uploadStatus === "uploading"
                      ? pct + "%"
                      : zh
                        ? "处理中"
                        : "Processing"}
                </span>
              )}
              <button
                type="button"
                className="rounded p-1 hover:bg-hover"
                data-composer-attachment-remove={file.id}
                aria-label={(zh ? "移除 " : "Remove ") + file.filename}
                onClick={() => onRemove(file.id)}
              >
                <X className="size-3.5" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
