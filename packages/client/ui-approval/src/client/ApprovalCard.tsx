/** Shared approval presentation; each caller retains its decision policy and answer channel. */
import { useCallback, useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { UiButton, UiCheckbox, UiLabel, Item, ItemContent, ItemTitle, ItemDescription, ItemFooter, StateDot } from '@deepseek-ai/dsh-client-ui-components/client'
import type { FactoryComponentPropsOf } from '@deepseek-ai/dsh-client-ui-slots/client'
import type {} from './contract/slots.ts'
import { ApprovalWarning } from './ApprovalWarning.tsx'

/**
 * Render one decision with caller-owned actions and an optional remember toggle.
 * @param props Request identity, copy, actions and correlated detail.
 * @returns The shared approval card, reset for each request.
 */
export function ApprovalCard(props: FactoryComponentPropsOf<'conversation.approval.card'>) {
  return <ApprovalFlow key={props.requestKey} {...props} />
}

function ApprovalFlow(props: FactoryComponentPropsOf<'conversation.approval.card'>) {
  const { requestKey, title, description, subject, warning, allowLabel, canAnswer, onAllow, onReject, remember, rejectCountdown, t } = props
  const detail = props.callId === undefined ? null : props.renderSlot('conversation.approval.detail', { callId: props.callId })
  const Portal = props.useDocumentPortal()
  const [answered, setAnswered] = useState(false)
  const [remembered, setRemembered] = useState(false)
  const waiting = useRef(false)
  const active = useRef(true)
  const composing = useRef(false)
  const compositionEnded = useRef(false)
  useEffect(() => {
    active.current = true
    return () => { active.current = false }
  }, [])
  const currentAllow = remembered && remember !== undefined ? remember.onAllow : onAllow
  const currentReject = remembered && remember !== undefined ? remember.onReject : onReject
  const answer = useCallback((send: () => Promise<void>): void => {
    if (waiting.current || !canAnswer()) return
    waiting.current = true
    setAnswered(true)
    void send().catch(() => {
      if (!active.current || !canAnswer()) return
      waiting.current = false
      setAnswered(false)
    })
  }, [canAnswer])
  const keydown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const element = event.target as Element
    if (event.defaultPrevented || !event.currentTarget.contains(document.activeElement)
      || element.closest('input, textarea, select, [contenteditable="true"], [contenteditable=""]') !== null) return
    if (event.key !== 'Enter' && event.key !== 'Escape') return
    if (event.key === 'Enter' && element.closest('button, a[href], [role="button"]') !== null) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    event.preventDefault()
    event.stopPropagation()
    // oxlint-disable-next-line typescript/no-deprecated -- IME 229 covers engines without isComposing.
    if (event.repeat || composing.current || compositionEnded.current || event.nativeEvent.isComposing || event.keyCode === 229) return
    answer(event.key === 'Enter' ? currentAllow : currentReject)
  }
  const answerReject = useCallback(() => { answer(currentReject) }, [answer, currentReject])
  const answerAllow = useCallback(() => { answer(currentAllow) }, [answer, currentAllow])
  const clearCountdown = answered ? undefined : rejectCountdown?.onClear
  let rejectLabel = t('reject')
  if (rejectCountdown !== undefined) {
    const seconds = Math.max(0, Math.ceil(rejectCountdown.remainingMs / 1000))
    rejectLabel = t('rejectCountdown', { seconds })
  }
  const checkboxHandlers = {
    onCheckedChange: (value) => { setRemembered(value === true) },
  } satisfies React.ComponentProps<typeof UiCheckbox>
  return (
    <div
      className="mx-auto w-full max-w-[var(--dsh-chat-max-width,760px)] px-4 py-2"
      data-approval-key={requestKey}
      aria-busy={answered}
      onKeyDown={keydown}
      onKeyUpCapture={() => { compositionEnded.current = false }}
      onCompositionStartCapture={() => { composing.current = true }}
      onCompositionEndCapture={() => { composing.current = false; compositionEnded.current = true }}
    >
      <Item variant="outline" size="sm"
        onMouseMove={clearCountdown}
        onFocusCapture={clearCountdown}
        onKeyDownCapture={clearCountdown}
      >
        <ItemContent className="min-w-0 gap-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground" role="status">
            <StateDot state={answered ? 'ongoing' : 'warning'} />
            {t('waiting')}
          </div>
          {subject !== undefined && (
            <div className="flex items-center gap-2">
              {subject.icon !== undefined && (
                <img src={subject.icon} alt="" width={40} height={40} draggable={false} className="size-10 rounded-lg object-contain" />
              )}
              <strong className="text-sm font-semibold">{subject.name}</strong>
            </div>
          )}
          <ItemTitle className="line-clamp-none wrap-anywhere">
            {title}
            {warning !== undefined && <ApprovalWarning warning={warning} Portal={Portal} />}
          </ItemTitle>
          {description && <ItemDescription className="line-clamp-none whitespace-pre-wrap">{description}</ItemDescription>}
          {detail && (
            <div role="group" tabIndex={0} aria-label={t('detail.aria')} className="max-h-[30vh] overflow-auto rounded-xl bg-muted p-3 font-mono text-sm whitespace-pre-wrap wrap-anywhere empty:hidden">
              {detail}
            </div>
          )}
        </ItemContent>
        <ItemFooter className="justify-end">
          {remember !== undefined && (
            <UiLabel className="mr-auto">
              <UiCheckbox disabled={answered} checked={remembered} {...checkboxHandlers} />
              {subject === undefined ? t('rememberChoice') : t('rememberChoiceForApp')}
            </UiLabel>
          )}
          <UiButton type="button" variant="ghost" size="sm" disabled={answered} onClick={answerReject}>
            {rejectLabel}
          </UiButton>
          <UiButton type="button" size="sm" disabled={answered} onClick={answerAllow}>
            {allowLabel ?? t(remember === undefined ? 'allowOnce' : 'allow')}
          </UiButton>
        </ItemFooter>
      </Item>
    </div>
  )
}
