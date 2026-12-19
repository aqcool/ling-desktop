/** Progress and failure of opening an execution host, shown before its directory browser. */

import { useCallback, useId, useRef, type ReactNode } from 'react'
import { IconWarningOutlineRegular, DialogContent, Dialog, UiButton, DialogFooter, DialogHeader, DialogTitle, Progress, CodeBlock, StateDot, focusWithoutRing } from '@deepseek-ai/dsh-client-ui-components/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { RemoteFailure } from '@deepseek-ai/dsh-typert-protocol'
import type { ExecHostOptionConnectStage } from '../types.ts'
import type { Opening } from './host-connection.ts'
import type { NS } from './locales.ts'
import css from './ExecHostConnectDialog.styles.ts'

/** Stages in the order a connection enters them; the bar fills by the entered stage's position. */
const STAGES = ['connect', 'platform', 'node', 'daemon', 'ripgrep', 'start'] as const satisfies readonly ExecHostOptionConnectStage[]

type Translate = PropsLocale<typeof NS>['t']

/** Props of the connection dialog. */
export interface ExecHostConnectDialogProps {
  /** The attempt to show: its host, the progress it reported, and its failure once it failed. */
  readonly opening: Opening
  /** Start the connection again. */
  readonly onRetry: () => void
  /** Abandon the attempt and close the dialog. */
  readonly onCancel: () => void
  /** This plugin's copy. */
  readonly t: Translate
}

/**
 * The localized failure sentence for one connection attempt, with recovery instructions for known setup failures.
 * @param failure - the failed call.
 * @param host - user-facing execution-host name.
 * @param t - copy.
 * @returns the sentence to show as the alert.
 */
function failureTextOf(failure: RemoteFailure, host: string, t: Translate): string {
  if (failure.code === 'execHostOption/unavailable' && failure.details.reason !== undefined) {
    return t(failure.details.reason, { host })
  }
  if (failure.code === 'execHostOption/unknown-host') return t('invalidSelection', { host })
  return t('connectFailedBody', { host })
}

/**
 * Render the connection modal: the stage in progress over a bar while the attempt runs, the reason once it failed,
 * and the attempt's diagnostic log in both states. The card keeps one size, and the log scrolls inside it with its
 * newest line in view.
 * @param props - the attempt, actions, and copy.
 * @returns the modal.
 */
export function ExecHostConnectDialog({ opening, onRetry, onCancel, t }: ExecHostConnectDialogProps): ReactNode {
  const { stage, failure } = opening
  const host = opening.host.displayName
  const stageId = useId()
  const cancel = useRef<HTMLButtonElement | null>(null)
  const stageLabel = t(stage === undefined ? 'connectWaiting' : `stage.${stage}`)
  const entered = stage === undefined ? 0 : STAGES.indexOf(stage)
  /** Retry from the button that the running state removes, so the keyboard moves to Cancel first. */
  const retry = useCallback((): void => {
    /* v8 ignore next -- React assigns the ref before a click can reach the handler. */
    if (cancel.current !== null) focusWithoutRing(cancel.current, { preventScroll: true })
    onRetry()
  }, [onRetry])
  return (
    <Dialog open onOpenChange={onCancel}>
      <DialogContent aria-label={t(failure === undefined ? 'connectTitle' : 'connectFailedTitle', { host })} aria-describedby={undefined} closeLabel={t('close')} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden ' + (css.dialog)}>
        <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
          <DialogHeader className="pr-6">
            <DialogTitle className="flex items-center gap-2">{failure !== undefined && <IconWarningOutlineRegular size={18} />}{t(failure === undefined ? 'connectTitle' : 'connectFailedTitle', { host })}</DialogTitle>
          </DialogHeader>
          <div className={css.content}>
            {failure === undefined
              ? (
                <>
                  <p className={css.lead}>{t('connectHint')}</p>
                  <div id={stageId} className={css.stage} role="status">
                    <StateDot state="ongoing" size={14} />
                    {stageLabel}
                  </div>
                  <Progress value={entered} max={STAGES.length} aria-labelledby={stageId} />
                </>
              )
              : <p className={css.lead} role="alert">{failureTextOf(failure, host, t)}</p>}
            <div className={css.log} role="region" aria-label={t('connectLogTitle')} tabIndex={0}>
              <CodeBlock
                className={css.logCard}
                code={opening.logs.join('\n')}
                toolbarLabels={{ codeLabel: t('connectLogTitle'), wrapLabel: t('logWrap'), unwrapLabel: t('logUnwrap') }}
                copyLabel={t('logCopy')}
                copiedLabel={t('logCopied')}
              />
            </div>
          </div>
        </div>
        <DialogFooter>
          <UiButton type="button" variant="outline" ref={cancel} data-modal-autofocus="" onClick={onCancel}>{t('cancel')}</UiButton>
          {failure === undefined ? null : <UiButton type="button" onClick={retry}>{t('connectRetry')}</UiButton>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
