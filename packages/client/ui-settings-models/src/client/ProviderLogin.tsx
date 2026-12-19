import { UiButton, UiInput, UiLabel } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { en } from './locales.ts'
import type { ModelsOperations } from './operations.ts'
import styles from './ModelsSection.styles.ts'

type Accounts = NonNullable<ModelsOperations['accounts']>
type Login = ReturnType<Accounts['login']>
type Frame = Login extends AsyncIterable<infer Item> ? Item : never

interface LoginProps {
  provider: string
  accounts: Accounts
  t: (key: keyof typeof en) => string
  signedIn: boolean
  disabled: boolean
  conflict: boolean
  onBusyChange: (busy: boolean) => void
}

/** Keep the verification URL, device code and replies private to the open editor. */
export function ProviderLogin({ accounts, provider, t, signedIn, conflict, disabled, onBusyChange }: LoginProps): ReactNode {
  const current = useRef<Login | undefined>(undefined)
  const [operation, setOperation] = useState<'login' | 'logout'>()
  const busy = operation !== undefined
  const section = useRef<HTMLDivElement>(null)
  const [failed, setFailed] = useState(false)
  const [notice, setNotice] = useState<Extract<Frame, { kind: 'notice' }>>()
  const [terms, setTerms] = useState<Extract<Frame, { kind: 'notice' }>>()
  const [prompt, setPrompt] = useState<Extract<Frame, { id: number; message: string }>>()
  const [answer, setAnswer] = useState('')
  useEffect(() => () => { current.current?.dispose() }, [])

  // 授权选项可能展开在吸底保存栏后面，切换步骤时将新操作移到可见区域。
  useEffect(() => {
    if (prompt === undefined && notice?.url === undefined) return
    const target = section.current
    target?.scrollIntoView({ block: 'center' })
    target?.querySelector<HTMLElement>('a, input, button')?.focus({ preventScroll: true })
  }, [prompt, notice?.url])

  const run = async (logout: boolean): Promise<void> => {
    setFailed(false)
    setOperation(logout ? 'logout' : 'login')
    onBusyChange(true)
    try {
      if (logout) {
        setFailed(!(await accounts.logout(provider)).ok)
        return
      }
      const stream = accounts.login(provider)
      current.current = stream
      for await (const frame of stream) {
        if (frame.kind === 'notice') {
          // Google 紧接着授权链接发送条款，分开显示才能保留真正的登录入口。
          if (provider === 'google-ai-ultra' && frame.linkLabel) setTerms(frame)
          else setNotice(frame)
        } else if (frame.kind === 'withdrawn') {
          setPrompt(previous => previous?.id === frame.id ? undefined : previous)
        } else if ('id' in frame) {
          setAnswer('')
          if (frame.kind === 'select') setNotice(undefined)
          setPrompt(frame)
        } else {
          setFailed(frame.kind === 'failed')
        }
      }
    } catch {
      setFailed(true)
    } finally {
      current.current = undefined
      setAnswer('')
      setNotice(undefined)
      setTerms(undefined)
      setPrompt(undefined)
      setOperation(undefined)
      onBusyChange(false)
    }
  }

  const reply = (value: string): void => {
    if (prompt === undefined) return
    try {
      current.current?.send({ id: prompt.id, value })
      setPrompt(undefined)
      setAnswer('')
    } catch {
      current.current?.dispose()
      setFailed(true)
    }
  }

  const codex = provider === 'openai-codex'
  const status = notice?.url !== undefined && (codex || provider === 'openai')
    ? t('loginVerify')
    : codex && prompt?.kind === 'select' ? t('loginMethod') : notice?.message ?? prompt?.message ?? t('loginWaiting')
  const buttonHandlers = { onClick: () => { void run(false) } }
  const buttonHandlers2 = { onClick: () => { void run(true) } }
  const inputHandlers = {
    onChange: (event) => { setAnswer(event.target.value) },
  } satisfies React.ComponentProps<typeof UiInput>
  const buttonHandlers3 = { onClick: () => { current.current?.dispose() } }
  return (
    <div ref={section} className={styles['field']}>
      {!busy && (
        <div className={styles['loginActions']}>
          {signedIn && <span className={styles['savedNotice']}>{t('accountSignedIn')}</span>}
          <UiButton variant="outline" size="sm" type="button" disabled={disabled || conflict}
            {...buttonHandlers}>{t(signedIn ? 'loginAgain' : 'login')}</UiButton>
          {signedIn && <UiButton variant="outline" size="sm" type="button" disabled={disabled}
            {...buttonHandlers2}>{t('logout')}</UiButton>}
        </div>
      )}
      {conflict && <span className={styles['advancedHint']}>{t('loginConflict')}</span>}
      {failed && <span role="alert" className={styles['error']}>{t('loginFailed')}</span>}
      {busy && (
        <>
          {(notice !== undefined || prompt === undefined || prompt.kind === 'select') && (
            <div role="status" className={styles['advancedHint']}>{status}</div>
          )}
          {notice?.url !== undefined && /^https:\/\//i.test(notice.url) && (
            <div className={styles['loginActions']}>
              <a className={styles['guideLink']} href={notice.url} target="_blank" rel="noopener noreferrer">{t('loginOpen')}</a>
              {notice.code !== undefined && <code>{notice.code}</code>}
            </div>
          )}
          {terms && (
            <div className={styles['advancedHint']}>
              {terms.message}{' '}
              {terms.url && /^https:\/\//i.test(terms.url) && (
                <a className={styles['guideLink']} href={terms.url} target="_blank" rel="noopener noreferrer">{terms.linkLabel}</a>
              )}
            </div>
          )}
          {prompt?.kind === 'select' && (
            <div className={styles['loginActions']}>
              {prompt.options.map((option) => {
                const buttonHandlers = { onClick: () => { reply(option.id) } }
                return <UiButton variant="outline" size="sm" type="button" key={option.id}
                  {...buttonHandlers}>
                  {codex && option.id === 'browser' ? t('loginBrowser')
                    : codex && option.id === 'device_code' ? t('loginDevice') : option.label}
                </UiButton>
              })}
            </div>
          )}
          {prompt !== undefined && prompt.kind !== 'select' && (
            <form className={styles['field']} onSubmit={(event) => { event.preventDefault(); reply(answer) }}>
              <UiLabel className={styles['field']}>
                {codex && prompt.kind === 'secret' ? t('loginPaste') : prompt.message}
                <UiInput className={styles['input']} type={prompt.kind === 'secret' ? 'password' : 'text'}
                  placeholder={prompt.placeholder} autoComplete="off" spellCheck={false}
                  value={answer} {...inputHandlers} />
              </UiLabel>
              <UiButton variant="default" size="sm" type="submit">{t('loginContinue')}</UiButton>
            </form>
          )}
          {operation === 'login' && <div className={styles['loginActions']}>
            <UiButton variant="outline" size="sm" type="button"
              {...buttonHandlers3}>{t('loginCancel')}</UiButton>
          </div>}
        </>
      )}
    </div>
  )
}
