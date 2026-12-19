/** Hand-back of a taken-over Agent terminal: the floating action, its foreground confirmation and its failure notice. */
import { useCallback, useRef, useState, type ReactNode } from 'react'
import {
  IconWarningOutlineRegular, DialogContent, Dialog, DialogFooter, DialogHeader, DialogDescription, DialogTitle, TooltipContent, UiButton,
  TooltipTrigger, UiTooltip,
} from '@deepseek-ai/dsh-client-ui-components/client'
import type { TerminalView } from '@deepseek-ai/dsh-api-terminal-controller/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './locales.ts'
import css from './terminal.styles.ts'

/** The model's hand-back request and localized copy. */
export interface TerminalHandBackProps extends PropsLocale<'sidebarTerminal'> {
  readonly model: Pick<TerminalView, 'handBack'>
}

/**
 * Offer to return a taken-over Agent terminal to its Agent. The Host asks for confirmation when the shell does not
 * own the foreground; the changed control arrives through the view state, whose owner then stops rendering this.
 * @param props - the terminal model and translated copy.
 * @returns the action over the top-right corner of the screen, with its confirmation dialog and failure notice.
 */
export function TerminalHandBack({ model, t }: TerminalHandBackProps): ReactNode {
  const [confirming, setConfirming] = useState(false)
  const [failure, setFailure] = useState<string>()
  // One request at a time. The controls stay enabled, because a disabled button would drop keyboard focus.
  const requesting = useRef(false)
  const handBack = useCallback(async (confirmed: boolean): Promise<void> => {
    if (requesting.current) return
    requesting.current = true
    setFailure(undefined)
    try {
      setConfirming(await model.handBack(confirmed) === 'needs-confirmation')
    } catch (error: unknown) {
      setConfirming(false)
      setFailure(error instanceof Error ? error.message : String(error))
    } finally {
      requesting.current = false
    }
  }, [model])
  const request = useCallback(() => { void handBack(false) }, [handBack])
  const confirm = useCallback(() => { void handBack(true) }, [handBack])
  const cancel = useCallback(() => { setConfirming(false) }, [])
  return <>
    {failure !== undefined && <p className={css.error} role="alert">{t('failed', { message: failure })}</p>}
    <div className={css.handBack}>
      <UiTooltip delayMs={500}>
        <TooltipTrigger asChild>
          <UiButton type="button" variant="outline" size="sm" className={css.handBackAction} onClick={request}>{t('handBack.action')}</UiButton>
        </TooltipTrigger>
        <TooltipContent side="bottom" portal>{t('handBack.hint')}</TooltipContent>
      </UiTooltip>
    </div>
    <Dialog open={confirming} onOpenChange={cancel}>
      <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden" aria-label={t('handBack.confirmTitle')} closeLabel={t('handBack.close')}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle className="flex items-center gap-2"><IconWarningOutlineRegular size={18} />{t('handBack.confirmTitle')}</DialogTitle>
            <DialogDescription>{t('handBack.confirmBody')}</DialogDescription>
          </DialogHeader>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" data-modal-autofocus onClick={cancel}>{t('handBack.cancel')}</UiButton>
          <UiButton type="button" onClick={confirm}>{t('handBack.action')}</UiButton>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </>
}
