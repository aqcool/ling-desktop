import type { ContextMenuTriggerProps } from '@deepseek-ai/dsh-client-ui-context-menu/client'
/** File identity, Sidebar preview, and contributed native actions for one delivery. */
import type { ReactNode } from 'react'
import { resolveWorkspacePath } from '@deepseek-ai/dsh-util-workspace-path'
import { UiButton, FileTypeIcon, fileExtension } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PresentedHost } from '../presented.ts'
import type { PresentedOpenPhase } from './present-open.ts'
import { basename, type PresentedPath } from './turn-deliverables.ts'
import type { NS } from './locales.ts'

function cardDescription(description: string | undefined, fallback: string): string {
  const trimmed = description?.replace(/\s*(?:\([^()]*\)|（[^（）]*）)\s*$/u, '').trim()
  return trimmed === undefined || trimmed === '' ? fallback : trimmed
}

/**
 * Render independent file actions without nesting buttons inside a clickable card.
 * @param props - durable file metadata, Sidebar preview, Host capabilities, gesture status, and localized copy.
 * @returns the file card and its anchored action menu.
 */
export function PresentedFileCard({ file, cwd, phase, host, onPreview, contextMenuProps, actions, t }: {
  file: PresentedPath
  cwd: string | undefined
  phase: PresentedOpenPhase | undefined
  host: PresentedHost | null
  onPreview: () => void
  contextMenuProps: ContextMenuTriggerProps
  actions: ReactNode
} & PropsLocale<typeof NS>) {
  const reveal = host?.fileManager ?? 'directory'
  const name = basename(file.path)
  const metadata = fileExtension(name).toUpperCase() || t('presented.file')
  const status = phase === undefined
    ? cardDescription(file.description, metadata)
    : t(reveal === 'directory' && phase === 'revealing' ? 'presented.directoryOpening'
      : reveal === 'directory' && phase === 'revealError' ? 'presented.directoryError' : `presented.${phase}`)
  return <div className="group/file relative box-border flex h-[60px] min-w-0 items-center gap-2.5 overflow-hidden rounded-lg border border-solid border-border bg-[var(--deliverable-fill)] px-2.5 py-2 text-foreground transition-[background-color] duration-120 ease-in-out [@media(hover:hover)]:hover:bg-[var(--deliverable-hover)]" data-presented-file>
    <UiButton variant="ghost" size="sm" type="button" className="absolute inset-0 z-[1] size-full p-0" title={resolveWorkspacePath(cwd, file.path)}
      aria-label={t('presented.previewCard', { name: file.path })} onClick={onPreview}
      {...contextMenuProps} />
    <span className="pointer-events-none relative z-[2] box-border grid size-10 flex-none place-items-center overflow-hidden rounded-lg border border-solid border-border bg-card text-primary"><FileTypeIcon path={file.path} size={20} /></span>
    <div className="pointer-events-none relative z-[2] flex min-w-0 flex-1 items-center justify-between gap-3">
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5">
        <span className="truncate text-sm leading-5 font-medium">{name}</span>
        <span className="truncate text-xs leading-4 font-normal text-muted-foreground data-[error=true]:text-destructive" data-presented-description role={phase === undefined ? undefined : 'status'}
          data-error={phase === 'error' || phase === 'revealError' || phase === 'nativeUnavailable' ? true : undefined}>
          <span className={phase === undefined ? '[@media(hover:hover)]:group-hover/file:hidden' : undefined}>
            {status}
          </span>
          <span className={phase === undefined ? 'hidden [@media(hover:hover)]:group-hover/file:inline' : 'hidden'}>{t('presented.preview')}</span>
        </span>
      </div>
      <div className="pointer-events-auto inline-flex flex-none">{actions}</div>
    </div>
  </div>
}
