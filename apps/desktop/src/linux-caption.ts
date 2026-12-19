/** Linux window controls in the isolated preload world. */
import { windowButton } from './caption-controls.generated.ts'
import { ipcRenderer } from 'electron'
import { DESKTOP_IPC } from './ipc.ts'
import { resolveDesktopLocale } from './locale.ts'

declare const __DSH_CAPTION_CSS__: string

/**
 * Mount controls over the welcome background or the shared workspace caption.
 * @param welcomeLocale - Fixed welcome locale, omitted for the live workspace.
 */
export function installLinuxCaption(welcomeLocale?: string): void {
  const workspace = welcomeLocale === undefined
  const mount = (): void => {
    const root = document.documentElement
    const host = document.createElement('div')
    host.dataset.windowControls = ''
    host.className = `fixed top-0 right-0 z-1100 flex [height:var(--dsh-windows-titlebar-height,40px)]
      [[data-fullscreen]_&]:hidden
      after:content-[''] after:hidden after:fixed after:inset-0 after:pointer-events-none
      after:rounded-[8px] after:shadow-[inset_0_0_0_1px_rgb(255_255_255_/_7%)]
      [body[data-ds-dark-theme]_&:not([data-maximized])]:after:block`
    const shadow = host.attachShadow({ mode: 'open' })
    const sheet = new CSSStyleSheet()
    sheet.replaceSync(typeof __DSH_CAPTION_CSS__ === 'string' ? __DSH_CAPTION_CSS__ : '')
    shadow.adoptedStyleSheets = [sheet]
    const button = (glyph: string, click: () => void): HTMLButtonElement => {
      const template = document.createElement('template')
      template.innerHTML = windowButton
      const control = template.content.firstElementChild as HTMLButtonElement
      control.classList.add('[-webkit-app-region:no-drag]')
      control.textContent = glyph
      control.onmousedown = (event) => { event.preventDefault() }
      control.onclick = click
      shadow.append(control)
      return control
    }
    const minimize = button('−', () => { ipcRenderer.send(DESKTOP_IPC.linuxCaption, 'minimize') })
    const maximize = workspace ? button('□', () => { ipcRenderer.send(DESKTOP_IPC.linuxCaption, 'maximize') }) : undefined
    const close = button('×', () => { ipcRenderer.send(DESKTOP_IPC.linuxCaption, 'dismiss') })
    const label = (): void => {
      const { messages } = resolveDesktopLocale(welcomeLocale ?? root.lang)
      minimize.title = messages.minimizeWindow
      if (maximize) maximize.title = messages.toggleMaximize
      close.title = messages.closeWindow
      for (const control of shadow.querySelectorAll('button')) control.setAttribute('aria-label', control.title)
    }
    label()
    const observer = new MutationObserver(label)
    const onMaximized = (_event: Electron.IpcRendererEvent, maximized: boolean): void => {
      host.toggleAttribute('data-maximized', maximized)
    }
    if (workspace) {
      observer.observe(root, { attributes: true, attributeFilter: ['lang'] })
      ipcRenderer.on(DESKTOP_IPC.linuxMaximized, onMaximized)
    }
    document.body.append(host)
    window.addEventListener('pagehide', () => {
      if (workspace) ipcRenderer.off(DESKTOP_IPC.linuxMaximized, onMaximized)
      observer.disconnect()
      host.remove()
    }, { once: true })
  }
  if (document.readyState === 'loading') window.addEventListener('DOMContentLoaded', mount, { once: true })
  else mount()
}
