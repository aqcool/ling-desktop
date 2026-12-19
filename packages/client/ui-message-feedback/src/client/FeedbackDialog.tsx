/**
 * The feedback dialog and its acknowledgement and failure toasts, rendered as one entry
 * of `conversation.input.overlay` so each Session owns exactly one of each.
 * The Modal and the Toast both portal to `document.body`; the overlay slot
 * only supplies the per-session controller and the composer card the toast
 * centers over.
 * @module @deepseek-ai/dsh-client-ui-message-feedback/client/FeedbackDialog
 */

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import {
  DialogContent, Dialog, DialogFooter, DialogHeader, DialogTitle, UiButton, UiTextarea, IconWarningOutlineRegular,
  Toast,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { FeedbackCategory } from '@deepseek-ai/dsh-command-feedback/types'
import type { FeedbackDialogProps } from './slots.ts'

/**
 * The chips in presentation order. A client bundle may not import a Host
 * package's values, so the taxonomy is restated as a complete record of the
 * `FeedbackCategory` union: a missing or foreign id is a compile error.
 */
const CATEGORY_CHIPS = {
  'task-result': true,
  'instruction-following': true,
  'product-interaction': true,
  'service-stability': true,
  'resource-cost': true,
  'security-privacy-permission': true,
  'other': true,
} satisfies Record<FeedbackCategory, true>
const CATEGORIES = Object.keys(CATEGORY_CHIPS) as FeedbackCategory[]

/** Failure codes with their own copy; every other code reads the generic line. */
const FAILURE_COPY: Partial<Record<string, 'error.conflict' | 'error.noteTooLarge'>> = {
  'version-conflict': 'error.conflict',
  'note-too-large': 'error.noteTooLarge',
}

/**
 * Render one Session's feedback dialog and toast.
 * @param props - the dialog hook, the draft verbs, and the locale seat.
 * @returns the modal while a target is open and either toast while it is showing.
 */
export function FeedbackDialog({
  useDialog, edit, submit, dismiss, dismissFailure, dismissToast, t,
}: FeedbackDialogProps) {
  const state = useDialog(s => s)
  // The toast centers over the composer card this entry renders inside of.
  const probeRef = useRef<HTMLSpanElement>(null)
  const [card, setCard] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    setCard(probeRef.current?.closest<HTMLElement>('[data-composer-card]') ?? null)
  }, [])
  const toast = state.toast
  const onToastDone = useCallback(() => { dismissToast(toast) }, [dismissToast, toast])
  // A toast retires with the entry that showed it: the Toast's own timer dies
  // on unmount, and the Session's controller must not replay it on return.
  useEffect(() => () => { dismissToast(toast) }, [dismissToast, toast])
  const failureCode = state.failure
  const failure = failureCode === null ? null : t(FAILURE_COPY[failureCode] ?? 'error.generic')
  const onFailureDone = useCallback(() => { dismissFailure() }, [dismissFailure])
  const onSubmit = useCallback((): void => { void submit() }, [submit])

  const detailHandlers = {
    onChange: (event) => { edit({ text: event.target.value }) },
  } satisfies React.ComponentProps<typeof UiTextarea>
  return (
    <>
      <span ref={probeRef} hidden />
      {toast > 0 && failure === null && (
        <Toast
          key={toast}
          text={t('toast.recorded')}
          tone="success"
          anchor={card}
          onDone={onToastDone}
        />
      )}
      {failure !== null && (
        <Toast
          key={`failure-${failureCode}`}
          text={failure}
          icon={<IconWarningOutlineRegular />}
          anchor={card}
          holdMs={6000}
          onDone={onFailureDone}
        />
      )}
      <Dialog open={state.target !== null} onOpenChange={dismiss}>
        <DialogContent aria-label={t('dialog.title')} aria-describedby={undefined} closeLabel={t('close')} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden max-w-md">
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto">
            <DialogHeader className="pr-6">
              <DialogTitle>{t('dialog.title')}</DialogTitle>
            </DialogHeader>
            <div>
              <div className="flex flex-wrap gap-2" role="group" aria-label={t('dialog.categories')}>
                {CATEGORIES.map((category) => {
                  const buttonHandlers = { onClick: () => { edit({ category: state.category === category ? null : category }) } }
                  return (
                    <UiButton variant={state.category === category ? 'default' : 'outline'} size="sm"
                      key={category}
                      type="button"
                      aria-pressed={state.category === category}
                      disabled={state.submitting}
                      {...buttonHandlers}
                    >
                      {t(`category.${category}`)}
                    </UiButton>
                  )
                })}
              </div>
              <UiTextarea
                className="mt-3 min-h-[104px] w-full resize-y px-3 py-2.5 leading-relaxed transition-shadow read-only:opacity-60"
                aria-label={t('dialog.detail')}
                placeholder={t('dialog.hint')}
                value={state.text}
                readOnly={state.submitting}
                {...detailHandlers}
              />
            </div>
          </div>
          <DialogFooter><UiButton type="button"
            className="px-5"
            disabled={state.submitting}
            onClick={onSubmit}>
            {state.submitting ? t('submitting') : t('submit')}
          </UiButton></DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
