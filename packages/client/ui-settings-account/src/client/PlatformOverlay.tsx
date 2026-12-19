/** Desktop Platform viewport; the native child owns remote content and credentials. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogTitle, preservePanelFocus, UiButton, IconChevronLeftOutlineRegular, spinMotion } from '@deepseek-ai/dsh-client-ui-components/client'
import type { GlobalStandardProps } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { PlatformPage } from './platform-pages.ts'
import { acquireOverlayInert } from './overlay-inert.ts'

const SPINNER_BG_IMAGE = 'url("data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMTkiIGhlaWdodD0iMjIiIHZpZXdCb3g9IjAgMCAxOSAyMiIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPGcgY2xpcC1wYXRoPSJ1cmwoI3BhaW50MF9hbmd1bGFyXzI5ODhfMzIzMjlfY2xpcF9wYXRoKSIgZGF0YS1maWdtYS1za2lwLXBhcnNlPSJ0cnVlIj48ZyB0cmFuc2Zvcm09Im1hdHJpeCgwLjAwNjk1MDQ4IDAuMDA2OTUwNDggLTAuMDA2OTUwNDggMC4wMDY5NTA0OCAxMC44Nzk3IDEwLjg3OTMpIj48Zm9yZWlnbk9iamVjdCB4PSItMTg2Ny40MiIgeT0iLTE4NjcuNDIiIHdpZHRoPSIzNzM0Ljg1IiBoZWlnaHQ9IjM3MzQuODUiPjxkaXYgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzE5OTkveGh0bWwiIHN0eWxlPSJiYWNrZ3JvdW5kOmNvbmljLWdyYWRpZW50KGZyb20gOTBkZWcscmdiYSgyNDYsIDI0NiwgMjQ2LCAwLjk5NDMpIDBkZWcscmdiYSgwLCAwLCAwLCAwLjgzKSAyNzMuMDI3ZGVnLHJnYmEoMCwgMCwgMCwgMCkgMjg3LjY5NGRlZyxyZ2JhKDI1NSwgMjU1LCAyNTUsIDEpIDM1MC40OTdkZWcscmdiYSgyNDYsIDI0NiwgMjQ2LCAwLjk5NDMpIDM2MGRlZyk7aGVpZ2h0OjEwMCU7d2lkdGg6MTAwJTtvcGFjaXR5OjAuNSI+PC9kaXY+PC9mb3JlaWduT2JqZWN0PjwvZz48L2c+PHBhdGggZD0iTTMuMTg2MjcgMTguNTcyMkMtMS4wNjIwOSAxNC4zMjM2IC0xLjA2MjA5IDcuNDM1MDIgMy4xODYyNyAzLjE4NjM5QzcuNDM0ODggLTEuMDYyMjIgMTQuMzIzMyAtMS4wNjIwNSAxOC41NzIxIDMuMTg2MzlMMTcuMDg3OCA0LjY3MDdDMTMuNjU5MSAxLjI0MjM2IDguMTAwMTEgMS4yNDMyMiA0LjY3MTYxIDQuNjcxNzNDMS4yNDMzNSA4LjEwMDI2IDEuMjQzMzUgMTMuNjU4MyA0LjY3MTYxIDE3LjA4NjhDOC4xMDAxMSAyMC41MTUzIDEzLjY1OTEgMjAuNTE2MiAxNy4wODc4IDE3LjA4NzlMMTguNTcyMSAxOC41NzIyQzE0LjMyMzMgMjIuODIwNiA3LjQzNDg4IDIyLjgyMDggMy4xODYyNyAxOC41NzIyWiIgZGF0YS1maWdtYS1ncmFkaWVudC1maWxsPSJ7JiMzNDt0eXBlJiMzNDs6JiMzNDtHUkFESUVOVF9BTkdVTEFSJiMzNDssJiMzNDtzdG9wcyYjMzQ7Olt7JiMzNDtjb2xvciYjMzQ7OnsmIzM0O3ImIzM0OzowLjAsJiMzNDtnJiMzNDs6MC4wLCYjMzQ7YiYjMzQ7OjAuMCwmIzM0O2EmIzM0OzowLjgyOTk5OTk4MzMxMDY5OTQ2fSwmIzM0O3Bvc2l0aW9uJiMzNDs6MC43NTg0MDg3MjUyNjE2ODgyM30seyYjMzQ7Y29sb3ImIzM0Ozp7JiMzNDtyJiMzNDs6MC4wLCYjMzQ7ZyYjMzQ7OjAuMCwmIzM0O2ImIzM0OzowLjAsJiMzNDthJiMzNDs6MC4wfSwmIzM0O3Bvc2l0aW9uJiMzNDs6MC43OTkxNDk2OTIwNTg1NjMyM30seyYjMzQ7Y29sb3ImIzM0Ozp7JiMzNDtyJiMzNDs6MS4wLCYjMzQ7ZyYjMzQ7OjEuMCwmIzM0O2ImIzM0OzoxLjAsJiMzNDthJiMzNDs6MS4wfSwmIzM0O3Bvc2l0aW9uJiMzNDs6MC45NzM2MDE4MTgwODQ3MTY4MH1dLCYjMzQ7dHJhbnNmb3JtJiMzNDs6eyYjMzQ7bTAwJiMzNDs6MTMuOTAwOTUzMjkyODQ2NjgwLCYjMzQ7bTAxJiMzNDs6LTEzLjkwMDk1MzI5Mjg0NjY4MCwmIzM0O20wMiYjMzQ7OjEwLjg3OTY3Nzc3MjUyMTk3MywmIzM0O20xMCYjMzQ7OjEzLjkwMDk1NDI0NjUyMDk5NiwmIzM0O20xMSYjMzQ7OjEzLjkwMDk1NDI0NjUyMDk5NiwmIzM0O20xMiYjMzQ7Oi0zLjAyMTY2NzAwMzYzMTU5MTh9LCYjMzQ7b3BhY2l0eSYjMzQ7OjAuNTAsJiMzNDtibGVuZE1vZGUmIzM0OzomIzM0O05PUk1BTCYjMzQ7LCYjMzQ7c3RvcHNWYXImIzM0OzpbeyYjMzQ7Y29sb3ImIzM0Ozp7JiMzNDtyJiMzNDs6MC4wLCYjMzQ7ZyYjMzQ7OjAuMCwmIzM0O2ImIzM0OzowLjAsJiMzNDthJiMzNDs6MC44Mjk5OTk5ODMzMTA2OTk0Nn0sJiMzNDtwb3NpdGlvbiYjMzQ7OjAuNzU4NDA4NzI1MjYxNjg4MjN9LHsmIzM0O2NvbG9yJiMzNDs6eyYjMzQ7ciYjMzQ7OjAuMCwmIzM0O2cmIzM0OzowLjAsJiMzNDtiJiMzNDs6MC4wLCYjMzQ7YSYjMzQ7OjAuMH0sJiMzNDtwb3NpdGlvbiYjMzQ7OjAuNzk5MTQ5NjkyMDU4NTYzMjN9LHsmIzM0O2NvbG9yJiMzNDs6eyYjMzQ7ciYjMzQ7OjEuMCwmIzM0O2cmIzM0OzoxLjAsJiMzNDtiJiMzNDs6MS4wLCYjMzQ7YSYjMzQ7OjEuMH0sJiMzNDtwb3NpdGlvbiYjMzQ7OjAuOTczNjAxODE4MDg0NzE2ODB9XSwmIzM0O3Zpc2libGUmIzM0Ozp0cnVlfSIvPgo8ZGVmcz4KPGNsaXBQYXRoIGlkPSJwYWludDBfYW5ndWxhcl8yOTg4XzMyMzI5X2NsaXBfcGF0aCI+PHBhdGggZD0iTTMuMTg2MjcgMTguNTcyMkMtMS4wNjIwOSAxNC4zMjM2IC0xLjA2MjA5IDcuNDM1MDIgMy4xODYyNyAzLjE4NjM5QzcuNDM0ODggLTEuMDYyMjIgMTQuMzIzMyAtMS4wNjIwNSAxOC41NzIxIDMuMTg2MzlMMTcuMDg3OCA0LjY3MDdDMTMuNjU5MSAxLjI0MjM2IDguMTAwMTEgMS4yNDMyMiA0LjY3MTYxIDQuNjcxNzNDMS4yNDMzNSA4LjEwMDI2IDEuMjQzMzUgMTMuNjU4MyA0LjY3MTYxIDE3LjA4NjhDOC4xMDAxMSAyMC41MTUzIDEzLjY1OTEgMjAuNTE2MiAxNy4wODc4IDE3LjA4NzlMMTguNTcyMSAxOC41NzIyQzE0LjMyMzMgMjIuODIwNiA3LjQzNDg4IDIyLjgyMDggMy4xODYyNyAxOC41NzIyWiIvPjwvY2xpcFBhdGg+PC9kZWZzPgo8L3N2Zz4K")'

/** Non-secret commands supplied by the desktop application preload. */
export interface PlatformBridge {
  /** @param page - supported Platform destination. @param bounds - viewport rectangle. @returns after document load. */
  open(this: void, page: PlatformPage, bounds: { x: number; y: number; width: number; height: number }): Promise<void>
  /** @param bounds - viewport rectangle. @returns after native bounds update. */
  setBounds(this: void, bounds: { x: number; y: number; width: number; height: number }): Promise<void>
  /** @returns after the native document is destroyed. */
  close(this: void): Promise<void>
}

/** Native commands, localized copy, and return action of the Platform container. */
interface PlatformLayerProps {
  bridge: PlatformBridge
  page: PlatformPage
  backLabel: string
  loadingLabel: string
  failureLabel: string
  retryLabel: string
  onClose: () => void
}

/**
 * @param props - native commands, localized copy, return action, and the owner's application document portal.
 * @returns full-window Platform container in the application document's body.
 */
export function PlatformOverlay({ Portal, ...props }: PlatformLayerProps & {
  Portal: ReturnType<GlobalStandardProps['useDocumentPortal']>
}) {
  // The layer's own effects run once the portal has placed it.
  return <Portal><PlatformLayer {...props} /></Portal>
}

function PlatformLayer({ bridge, page, backLabel, loadingLabel, failureLabel, retryLabel, onClose }: PlatformLayerProps) {
  const layer = useRef<HTMLDivElement>(null)
  const back = useRef<HTMLButtonElement>(null)
  const viewport = useRef<HTMLDivElement>(null)
  const [attempt, setAttempt] = useState(0)
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading')
  // Restore inertness and focus in the layout cleanup, so a Modal mounted by the
  // same commit records the restored focus before it takes its own.
  useLayoutEffect(() => {
    const previousFocus = document.activeElement as HTMLElement | null
    // The layer's portal wrapper is the body child that stays interactive.
    const background = Array.from(document.body.children as HTMLCollectionOf<HTMLElement>)
      .filter(element => !element.contains(layer.current) && !element.hasAttribute('data-window-controls'))
      .map(element => acquireOverlayInert(element))
    back.current?.focus()
    return () => {
      for (const release of background) release()
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])
  // A retry or a destination change replaces the surface holding focus with the
  // loading state, so the return action takes it back on each attempt.
  useLayoutEffect(() => { back.current?.focus() }, [page, attempt])
  useEffect(() => {
    const element = viewport.current as HTMLDivElement
    let closed = false
    const bounds = () => {
      const rect = element.getBoundingClientRect()
      return { x: rect.x, y: rect.y, width: rect.width, height: rect.height }
    }
    const fail = () => { if (!closed) setStatus('failed') }
    setStatus('loading')
    void bridge.open(page, bounds()).then(() => { if (!closed) setStatus('loaded') }, fail)
    const observer = new ResizeObserver(() => { void bridge.setBounds(bounds()).catch(fail) })
    observer.observe(element)
    return () => {
      closed = true
      observer.disconnect()
      void bridge.close().catch(() => {
        // Window teardown may remove the desktop IPC receiver before React unmounts.
      })
    }
  }, [bridge, page, attempt])
  const retry = useCallback((): void => { setAttempt(value => value + 1) }, [])
  return <Dialog open onOpenChange={onClose}>
    <DialogContent ref={layer} showCloseButton={false} aria-describedby={undefined}
      onPointerDownOutside={preservePanelFocus}
      className="fixed inset-0 z-[1001] flex max-w-none translate-x-0 translate-y-0 flex-col gap-0 rounded-none border-0 p-0 sm:max-w-none [[data-windows-titlebar]_&]:pt-[var(--dsh-windows-titlebar-height)]" aria-modal="true" aria-label={backLabel}
      data-shortcut-modal="platform">
      <DialogTitle className="sr-only">{backLabel}</DialogTitle>
      <header className="[-webkit-app-region:initial] box-border h-12 flex-none py-1.5 px-4 border-0 border-b border-solid border-b-border" data-window-drag>
        <div className="flex items-center gap-6 pt-[5px]">
          <span className="hidden w-[60.667px] h-[14px] flex-none [[data-platform='darwin']_&]:block" aria-hidden="true" />
          <UiButton variant="outline" size="sm" ref={back} className="inline-flex items-center justify-center gap-2 box-border leading-5.5 whitespace-nowrap" onClick={onClose}>
            <IconChevronLeftOutlineRegular size={16} />{backLabel}
          </UiButton>
        </div>
      </header>
      <div ref={viewport} className="relative flex-1 min-h-0 text-muted-foreground">
        {status !== 'loaded' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-4" role="status" aria-label={status === 'loading' ? loadingLabel : undefined}>
          {status === 'failed' ? <>
            <span className="text-muted-foreground text-sm leading-5.5 text-center">{failureLabel}</span>
            <UiButton type="button" variant="outline" size="sm" className="min-w-[58px]" onClick={retry}>{retryLabel}</UiButton>
          </> : <span ref={spinMotion} className="relative size-6" aria-hidden="true">
            <span className="absolute left-[1.12px] top-[1.121px] w-[18.572px] h-[21.759px] bg-center bg-[length:100%_100%] bg-no-repeat" style={{ backgroundImage: SPINNER_BG_IMAGE }} />
          </span>}
        </div>}
      </div>
    </DialogContent>
  </Dialog>
}
