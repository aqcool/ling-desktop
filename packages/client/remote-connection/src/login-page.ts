/** Remote-owned anonymous login document, without Client boot data. */
import { tokenForm as loginForm } from './login-controls.generated.ts'
import { loginLocales } from './login-locales.ts'

/** Public capabilities shown by the anonymous login page. */
export interface AuthenticationPageOptions {
  /** Whether the default Token provider has published its login entry. */
  readonly tokenLoginEnabled: boolean
  /** Whether the Remote provider accepts device-pairing requests. */
  readonly pairingEnabled?: boolean
}

declare const __DSH_LOGIN_SPINNER__: string
const spinner = typeof __DSH_LOGIN_SPINNER__ === 'string' ? __DSH_LOGIN_SPINNER__ : ''
declare const __DSH_LOGIN_CSS__: string
const pageStyle = typeof __DSH_LOGIN_CSS__ === 'string' ? __DSH_LOGIN_CSS__ : ''

function scriptJson(value: typeof loginLocales): string {
  return JSON.stringify(value).replaceAll('<', '\\u003c')
}

function documentHtml(title: string, content: string, script: string, pairingEnabled = false): string {
  return `<!doctype html>
<html lang="en" class="scheme-light-dark bg-[light-dark(#fafafa,#171717)] text-[light-dark(#222,#eee)] antialiased"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex"><title>${title}</title><style>${pageStyle}</style></head><body class="min-h-dvh text-sm leading-normal wrap-anywhere data-[qr-pending]:bg-[light-dark(#fff,#171717)]"><main class="flex min-h-dvh items-center justify-center [padding:max(24px,env(safe-area-inset-top))_max(16px,env(safe-area-inset-right))_max(24px,env(safe-area-inset-bottom))_max(16px,env(safe-area-inset-left))]"><section id="auth-card" class="flex w-full max-w-[360px] min-w-0 flex-col gap-3 [&:not(:has(.methods))]:rounded-xl [&:not(:has(.methods))]:border [&:not(:has(.methods))]:border-current/15 [&:not(:has(.methods))]:bg-[light-dark(#fff,#232324)] [&:not(:has(.methods))]:p-6" aria-labelledby="title">${content}</section><div id="qr-pending" class="flex flex-col items-center gap-4 text-center" hidden><div class="text-base font-medium tracking-[.08em]">${loginLocales.en.productName}</div><div class="size-6 rounded-full border-2 border-current/10 border-t-current" data-login-spinner aria-hidden="true"></div><p id="pending-status" class="text-xs/4.5 text-current/60" role="status"></p></div></main><script>${script}</script><script>${spinner}</script>${pairingEnabled ? '<script defer src="./pairing/client.js"></script>' : ''}</body></html>`
}

/**
 * Submit a Token through its own HTTP exchange without starting Client plugins.
 * Failed submissions remain on this page; page departure cancels an in-flight request.
 * @param locales - public copy embedded beside the entry.
 * @param exchangeQr - QR exchange initializer embedded with this function; defaults to the root-entry handler.
 */
export function enterAuthenticationPage(
  locales: typeof loginLocales,
  exchangeQr: (locales: typeof loginLocales) => void = enterBrowser,
): void {
  const language = navigator.language.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  const t = locales[language]
  document.documentElement.lang = language
  document.title = t.authenticationTitle
  const title = document.getElementById('title') as HTMLElement
  title.textContent = t.authenticationTitle
  const form = document.getElementById('token-form') as HTMLFormElement | null
  const description = document.getElementById('description') as HTMLElement
  description.textContent = form === null && document.querySelector('dsh-device-pairing') === null
    ? t.authenticationUnavailable : t.authenticationDescription
  const clean = new URL(location.href)
  clean.searchParams.delete('token')
  history.replaceState(null, '', clean)
  if (form !== null) {
    const input = document.getElementById('token') as HTMLInputElement
    const error = document.getElementById('token-error') as HTMLElement
    const submit = document.getElementById('token-submit') as HTMLButtonElement
    const label = document.getElementById('token-label') as HTMLElement
    const hint = document.getElementById('token-hint') as HTMLElement
    label.textContent = t.tokenLabel
    input.placeholder = t.tokenPlaceholder.replace('{url}', () => `${clean.origin}${clean.pathname}`)
    hint.textContent = t.tokenHint
    submit.textContent = t.tokenSubmit
    input.addEventListener('input', () => {
      input.removeAttribute('aria-invalid')
      error.textContent = ''
    })
    let pending: AbortController | undefined
    form.addEventListener('submit', (event) => {
      event.preventDefault()
      if (pending !== undefined) return
      let token = input.value.trim()
      if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
        try {
          const values = new URL(token).searchParams.getAll('token')
          token = values.length === 1 ? values.join('') : ''
        } catch (_invalidUrl) {
          // A pasted value that is neither a Token nor a URL cannot start an exchange.
          token = ''
        }
      }
      if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
        error.textContent = t.tokenInvalid
        input.setAttribute('aria-invalid', 'true')
        return
      }
      const target = new URL(form.action)
      target.searchParams.set('token', token)
      const lifetime = new AbortController()
      const abort = lifetime.abort.bind(lifetime, undefined)
      window.addEventListener('pagehide', abort, { once: true })
      pending = lifetime
      submit.disabled = true
      submit.textContent = t.tokenPending
      form.setAttribute('aria-busy', 'true')
      error.textContent = ''
      input.removeAttribute('aria-invalid')
      void fetch(target.href, {
        method: 'GET', credentials: 'same-origin', cache: 'no-store', redirect: 'follow', signal: lifetime.signal,
      }).then((response) => {
        if (lifetime.signal.aborted) return
        if (response.status === 200) location.replace('./')
        else {
          error.textContent = response.status === 401 ? t.tokenInvalid : t.tokenFailed
          if (response.status === 401) input.setAttribute('aria-invalid', 'true')
        }
      }).catch(() => {
        if (!lifetime.signal.aborted) error.textContent = t.tokenFailed
      }).finally(() => {
        window.removeEventListener('pagehide', abort)
        pending = undefined
        submit.disabled = false
        submit.textContent = t.tokenSubmit
        form.removeAttribute('aria-busy')
      })
    })
  }
  exchangeQr(locales)
}

/**
 * Render Remote's root login page, without a Token value or private boot data.
 * @param options - Token login and device-pairing availability.
 * @returns sign-in cards and a separate full-page QR exchange status, without authenticated Client modules.
 */
export function renderAuthenticationPage(options: AuthenticationPageOptions): string {
  const t = loginLocales.en
  const tokenForm = options.tokenLoginEnabled ? loginForm : ''
  const pairing = options.pairingEnabled
    ? `<dsh-device-pairing><noscript><p>${t.pairingScriptRequired}</p></noscript></dsh-device-pairing>` : ''
  const methods = tokenForm || pairing ? `<div class="methods grid gap-6 *:min-w-0 *:rounded-xl *:border *:border-current/15 *:bg-[light-dark(#fff,#232324)] *:p-6">${tokenForm}${pairing}</div>` : ''
  const content = `<h1 id="title" class="text-xl font-medium">${t.authenticationTitle}</h1><p id="description" class="text-current/75">${options.tokenLoginEnabled || options.pairingEnabled ? t.authenticationDescription : t.authenticationUnavailable}</p><div id="qr-notice" class="flex flex-col gap-2 rounded-lg border border-current/15 bg-[light-dark(#f5f5f5,#2a2a2b)] p-3 data-[state=error]:border-[light-dark(#f5b5b5,#8c3030)] data-[state=error]:bg-[light-dark(#fff3f3,#381e1e)] data-[state=error]:text-[light-dark(#a10c0c,#ffb3b3)]" hidden><p id="status" role="status"></p><a id="open" class="text-sm underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2" href="./" hidden>${t.open}</a></div>${methods}`
  return documentHtml(t.authenticationTitle, content, `(${enterAuthenticationPage.toString()})(${scriptJson(loginLocales)},(${enterBrowser.toString()}))`, options.pairingEnabled)
}

/**
 * Exchange an invitation fragment behind a full-page status; failures restore the sign-in choices.
 * @param locales - copy embedded with the root-page initializer.
 */
export function enterBrowser(locales: typeof loginLocales): void {
  const current = new URL(location.href)
  const token = current.hash.slice(1)
  if (current.searchParams.get('login') !== 'qr' && token.length === 0) return
  const clean = new URL(current.pathname, current)
  history.replaceState(null, '', clean)
  const target = new URL(clean)
  target.searchParams.set('login', 'qr')
  const t = locales[document.documentElement.lang === 'zh' ? 'zh' : 'en']
  const card = document.getElementById('auth-card') as HTMLElement
  const pending = document.getElementById('qr-pending') as HTMLElement
  const pendingStatus = document.getElementById('pending-status') as HTMLElement
  const notice = document.getElementById('qr-notice') as HTMLElement
  const status = document.getElementById('status') as HTMLElement
  const open = document.getElementById('open') as HTMLAnchorElement
  open.textContent = t.open
  // Object methods keep Host-side name helpers out of the serialized browser script.
  const { showError } = {
    showError(this: void, message: string, checkApp = false): void {
      delete document.body.dataset.qrPending
      pending.hidden = true
      card.hidden = false
      notice.hidden = false
      status.textContent = message
      status.setAttribute('role', 'alert')
      notice.dataset.state = 'error'
      open.hidden = !checkApp
    },
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
    showError(t.invalid)
    return
  }
  pendingStatus.textContent = t.pending
  card.hidden = true
  pending.hidden = false
  document.body.dataset.qrPending = ''
  const lifetime = new AbortController()
  const { abort } = {
    abort(this: void): void {
      lifetime.abort()
      showError(t.networkFailed, true)
    },
  }
  window.addEventListener('pagehide', abort, { once: true })
  void fetch(`${target.pathname}${target.search}`, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { 'content-type': 'text/plain' },
    body: token,
    signal: lifetime.signal,
  }).then((response) => {
    if (lifetime.signal.aborted) return
    switch (response.status) {
      case 204: location.replace('./'); break
      case 410: showError(t.invalid); break
      case 403: showError(t.forbidden); break
      case 503: showError(t.unavailable); break
      default: showError(t.failed)
    }
  }).catch(() => {
    // A lost response may follow a successful single-use exchange; the app link checks that outcome.
    if (!lifetime.signal.aborted) showError(t.networkFailed, true)
  }).finally(() => { window.removeEventListener('pagehide', abort) })
}
