/** Shared modal chrome for every step registered by this onboarding plugin. */

import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { DialogContent, Dialog, DialogTitle } from '@deepseek-ai/dsh-client-ui-components/client'
import css from './OnboardingModal.styles.ts'

const ignoreImplicitDismiss = (): void => {}

/**
 * Render a blocking onboarding dialog and keep the application root inert.
 * @param props.title - accessible and visible dialog title.
 * @param props.focusTitle - focus the title when the step has no form control.
 * @param props.children - step-owned body and actions.
 * @returns the body-portaled modal.
 */
export function OnboardingModal({
  title, focusTitle = false, children,
}: {
  title: string
  focusTitle?: boolean
  children: ReactNode
}): ReactNode {
  const titleRef = useRef<HTMLHeadingElement | null>(null)

  useEffect(() => {
    const appRoot = document.getElementById('root')
    if (appRoot === null) return
    const previous = appRoot.inert
    appRoot.inert = true
    return () => { appRoot.inert = previous }
  }, [])

  useEffect(() => {
    if (focusTitle) titleRef.current?.focus()
  }, [focusTitle])

  return (
    <Dialog open onOpenChange={ignoreImplicitDismiss}>
      <DialogContent aria-label={title}
        aria-describedby={undefined} showCloseButton={false} className={'flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden gap-0 p-0 ' + (css.dialog)}>
        <DialogTitle asChild><span className="sr-only">{title}</span></DialogTitle>
        <div className={css.content}>
          <h2 ref={titleRef} className={css.title} tabIndex={focusTitle ? -1 : undefined}>{title}</h2>
          <div className={css.body}>{children}</div>
        </div>

      </DialogContent>
    </Dialog>
  )
}
