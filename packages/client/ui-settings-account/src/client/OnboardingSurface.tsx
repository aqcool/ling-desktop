/** Body-level introduction with shared background interaction ownership. */
import { acquireOverlayInert } from './overlay-inert.ts'
import { useLayoutEffect } from 'react'
import type { ReactNode } from 'react'

/**
 * Render an onboarding stage, which its owner places in the application
 * document's body portal, and keep the application root inert while mounted. Completion reveals the root beneath a fading stage;
 * native titlebar controls, dialogs, and account pages remain above the stage.
 * @param props.children - the step's page content, centered on the stage.
 * @param props.exiting - reveal the application while the owner retains the stage for its 180ms exit.
 * @returns the overlay tree.
 */
export function OnboardingSurface({ children, exiting = false }: { children: ReactNode; exiting?: boolean }) {
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    if (root) return acquireOverlayInert(root)
  }, [])
  useLayoutEffect(() => {
    const root = document.getElementById('root')
    if (!root || exiting) return
    root.classList.add('data-[onboarding]:opacity-0!')
    root.dataset.onboarding = ''
    return () => {
      delete root.dataset.onboarding
      root.classList.remove('data-[onboarding]:opacity-0!')
    }
  }, [exiting])

  return (
    <div
      className="fixed inset-0 z-[900] flex flex-col bg-background select-none [[data-platform='darwin']_&]:bg-transparent transition-opacity duration-[180ms] ease-out data-[exiting]:opacity-0 data-[exiting]:pointer-events-none motion-reduce:transition-none"
      data-exiting={exiting || undefined}
      role="presentation"
    >
      <div
        className="[[data-platform='darwin']_&]:absolute [[data-platform='darwin']_&]:inset-2 [[data-platform='darwin']_&]:pointer-events-none [[inert]_&]:[-webkit-app-region:no-drag]"
        data-window-drag
        aria-hidden="true"
      />
      <div className="flex flex-1 min-h-0 justify-center overflow-auto" data-window-drag-controls>{children}</div>
    </div>
  )
}
