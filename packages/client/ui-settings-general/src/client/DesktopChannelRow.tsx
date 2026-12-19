/** Desktop channel selection; persistence and updater transitions remain in Electron. */
import { useCallback, useState } from 'react'
import {
  MenuNavigation, DropdownMenu, UiButton, Toast, IconWarningOutlineRegular, IconLoadingOutlineRegular, IconChevronDownOutlineRegular,
  spinMotion, DropdownMenuContent, DropdownMenuTrigger } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { DesktopChannelSnapshot, DesktopChannelSource } from './desktop-channel-source.ts'
import type { DesktopUpdateChannel } from '../types.ts'

/** Framework-bound shell state and explicit selection action. */
export interface DesktopChannelRowInjected {
  hooks: { channel: DesktopChannelSource['store'] }
  select(channel: DesktopUpdateChannel): Promise<void>
}

/**
 * Render the Desktop-only channel control without depending on a Host settings service.
 * @param props - Shell observation, selection action and localized copy.
 * @returns The General settings row.
 */
export function DesktopChannelRow({ useChannel, select, t }:
  PropsRuntime<'settings.general.group.updates.item'> & PropsLocale<'settings'> & InjectFace<DesktopChannelRowInjected>) {
  const { state, failed, pending } = useChannel(value => value)
  const [open, setOpen] = useState(false)
  const closeMenu = useCallback((): void => { setOpen(false) }, [])
  const selectChannel = useCallback((id: string): void => {
    setOpen(false)
    void select(id as DesktopUpdateChannel)
  }, [select])
  const busy = pending !== undefined || state?.changing === true
  const channel = pending ?? state?.channel
  const handleTitleClick = useCallback(() => { setOpen(!open) }, [setOpen, open])
  return <div className="flex items-center justify-between gap-4 py-3" role="group" aria-label={t('desktop.channel.title')}>
    <div className="min-w-0 flex-1">
      <div className="text-sm font-medium leading-5 text-foreground">{t('desktop.channel.title')}</div>
      <div className="mt-1 text-[13px] leading-5 text-muted-foreground">{t('desktop.channel.description')}</div>
      {(failed || state?.error !== undefined) && <div className="mt-1 text-xs text-destructive" role="alert">{t(failed ? 'desktop.channel.readError' : 'desktop.channel.error')}</div>}
    </div>
    <DropdownMenu open={open} modal={false}>
      <MenuNavigation open={open} onClose={closeMenu} portal align="end"
        selectedId={channel ?? ''}
        items={[{ id: 'stable', label: t('desktop.channel.stable') }, { id: 'develop', label: t('desktop.channel.develop') },
          ...(state?.unlocked === true ? [{ id: 'nightly', label: t('desktop.channel.nightly') }] : [])]}
        onSelect={selectChannel}
        anchor={<UiButton variant="outline" size="sm" type="button" className="inline-flex shrink-0 items-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50 font-normal" disabled={busy || state === undefined}
          aria-busy={busy} aria-label={t('desktop.channel.title')} aria-haspopup="menu" aria-expanded={open}
          onClick={handleTitleClick}>
          {channel === undefined || channel === null
            ? t('desktop.channel.unavailable') : t(`desktop.channel.${channel}`)}
          {busy ? <IconLoadingOutlineRegular ref={spinMotion} className="size-3.5 shrink-0 text-muted-foreground" /> : <IconChevronDownOutlineRegular className="size-3.5 shrink-0 text-muted-foreground" />}
        </UiButton>} >
        {({ anchor, anchorProps, triggerProps, content }) => (
          <span {...anchorProps}>
            {anchor}
            {triggerProps !== undefined && <DropdownMenuTrigger asChild><span {...triggerProps} /></DropdownMenuTrigger>}
            {content !== undefined && <DropdownMenuContent {...content} />}
          </span>
        )}
      </MenuNavigation>
    </DropdownMenu>
  </div>
}

/** Shell-owned operation feedback that survives closing Settings. */
export interface DesktopChannelToastInjected {
  hooks: { channel: DesktopChannelSource['store'] }
  dismiss(sequence: number): void
  openConfiguration(): void
}

/** The latest channel save result, dismissed by the notice's own sequence. */
function ChannelResultToast({ notice, dismiss, openConfiguration, t }: {
  readonly notice: NonNullable<DesktopChannelSnapshot['notice']>
  readonly dismiss: DesktopChannelToastInjected['dismiss']
  readonly openConfiguration: DesktopChannelToastInjected['openConfiguration']
  readonly t: PropsLocale<'settings'>['t']
}) {
  const done = useCallback((): void => { dismiss(notice.sequence) }, [dismiss, notice.sequence])
  return <Toast key={notice.sequence} text={t(`desktop.channel.result.${notice.outcome}`)}
    {...notice.outcome === 'configuration' ? { holdMs: 10_000,
      actions: [{ label: t('desktop.channel.details'), onClick: openConfiguration }] } : {}}
    onDone={done} {...notice.outcome === 'applied' ? { tone: 'success' as const } : { icon: <IconWarningOutlineRegular /> }} />
}

/**
 * Render the latest channel save result outside Settings.
 * @param props - Shared operation state, dismissal and localized copy.
 * @returns A transient toast, or nothing.
 */
export function DesktopChannelToast({ useChannel, dismiss, openConfiguration, t }:
  PropsRuntime<'shell.overlay'> & PropsLocale<'settings'> & InjectFace<DesktopChannelToastInjected>) {
  const notice = useChannel(value => value.notice)
  if (notice === undefined) return null
  return <ChannelResultToast notice={notice} dismiss={dismiss} openConfiguration={openConfiguration} t={t} />
}
