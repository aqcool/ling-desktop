import { useMemo, useState, type ReactNode } from 'react'
import {
  UiSwitch, NativeSelect, NativeSelectOption, UiButton, UiInput, UiLabel, CodeBlock,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { FontSettingsGroup, type FontSettingsInjected } from './FontSettingsGroup.tsx'
import { AppearanceRow, type AppearanceRowComponentProps, type AppearanceRowInjected } from './AppearanceRow.tsx'
import { codeThemes, icons, type Appearance } from './appearance.ts'
import indigo from './assets/application-icons/fold-indigo.png'
import coral from './assets/application-icons/fold-coral.png'
import dark from './assets/application-icons/relay-dark.png'
import light from './assets/application-icons/relay-light.png'

const images = { 'fold-indigo': indigo, 'fold-coral': coral, 'relay-dark': dark, 'relay-light': light }
const sample = `const themePreview: ThemeConfig = {
  surface: "sidebar",
  accent: "#339CFF",
  contrast: 45,
};`

export interface AppearanceSectionInjected extends AppearanceRowInjected, FontSettingsInjected {
  setAppearance: (patch: Partial<Appearance>) => boolean
}

type Props = AppearanceRowComponentProps & PropsRuntime<'settings.section'> & AppearanceSectionInjected

/** LING's device-specific appearance options and shared theme controls. */
export function AppearanceSection(props: Props) {
  const { useTheme, t, setAppearance } = props
  const { appearance: prefs, active } = useTheme(snapshot => snapshot)
  const [failed, setFailed] = useState(false)
  const switches = useMemo(() => {
    const change = (field: keyof Appearance) => (checked: boolean) => { setFailed(!setAppearance({ [field]: checked })) }
    return {
      lineNumbers: change('lineNumbers'), wrap: change('wrap'),
    }
  }, [setAppearance])
  if (!prefs) return null
  const platform = document.documentElement.dataset.platform
  const save = (patch: Partial<Appearance>) => { setFailed(!setAppearance(patch)) }
  const row = (label: string, description: string, control: ReactNode, detail?: ReactNode) => (
    <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 border-t border-border py-3 [&>:first-child]:flex-[1_1_240px] [&>:first-child]:min-w-0 [&>:nth-child(2)]:ml-auto">
      <div>
        <div className="text-sm font-medium leading-5">{label}</div>
        <div className="mt-1 text-[13px] leading-5 text-muted-foreground">{description}</div>
      </div>
      {control}
      {detail && <div className="flex-[1_0_100%] min-w-0">{detail}</div>}
    </div>
  )
  const toggle = (field: keyof typeof switches,
    key: 'showLineNumbers' | 'wrapLongLines', detail?: ReactNode) => {
    return row(t(key), t(`${key}Description`), <UiSwitch checked={prefs[field]} aria-label={t(key)} onCheckedChange={switches[field]} />, detail)
  }
  const uiSize = prefs.uiSize
  const uiFontSizeHandlers = {
    onKeyDown: (event) => {
      if (event.key === 'Enter') event.currentTarget.blur()
      if (event.key === 'Escape') event.currentTarget.value = String(uiSize)
    },
    onBlur: ({ currentTarget: input }) => {
      const px = Number.isFinite(input.valueAsNumber) ? Math.max(12, Math.min(20, Math.round(input.valueAsNumber))) : uiSize
      input.value = String(px)
      if (px !== uiSize) save({ uiSize: px })
    },
  } satisfies React.ComponentProps<typeof UiInput>
  const uiSizeControl = (
    <UiLabel className="flex items-center gap-2">
      <UiInput key={uiSize} className="w-20" type="number" aria-label={t('uiFontSize')} min={12} max={20} defaultValue={uiSize}
        {...uiFontSizeHandlers} />
      {t('fontSize.unit')}
    </UiLabel>
  )
  const modes = ['light', 'dark'] as const
  return (
    <div className="flex min-w-0 flex-col gap-8 text-sm text-foreground">
      <header className="flex flex-col gap-2">
        <h2 className="m-0 text-2xl font-normal leading-8">{t('appearance.title')}</h2>
        <p className="m-0 text-sm leading-5 text-muted-foreground">{t('appearance.interfaceDescription')}</p>
      </header>
      {failed && <div role="alert">{t('saveError')}</div>}
      <section>
        <h3 className="mb-3 text-sm font-medium leading-5">{t('appearance.interfaceTitle')}</h3>
        <AppearanceRow {...props} />
        {platform && row(t('applicationIcon'), t('applicationIconDescription'),
          <div className="flex flex-wrap items-center gap-2">
            {icons.map((icon) => {
              const buttonHandlers = { onClick: () => { save({ icon }) } }
              return (
                <UiButton variant={prefs.icon === icon ? 'outline' : 'ghost'} size="icon-lg" key={icon} type="button" aria-pressed={prefs.icon === icon} {...buttonHandlers}
                  aria-label={t(`applicationIcon.${icon}`)} title={t(`applicationIcon.${icon}`)}>
                  <img src={images[icon]} alt="" draggable={false} className="size-full" />
                </UiButton>
              )
            })}
          </div>)}
        {row(t('uiFontSize'), t('uiFontSizeDescription'), uiSizeControl)}
        <FontSettingsGroup {...props} />
      </section>
      <section>
        <h3 className="mb-1 text-sm font-medium leading-5">{t('appearance.codeTitle')}</h3>
        <p className="mb-3 text-[13px] leading-5 text-muted-foreground">{t('appearance.codeDescription')}</p>
        {modes.map((mode) => {
          const key = `${mode}Theme` as const
          const nativeSelectHandlers = {
            onChange: (event) => { save({ [key]: event.currentTarget.value }) },
          } satisfies React.ComponentProps<typeof NativeSelect>
          return <div key={mode}>{row(t(key), t(`${key}Description`),
            <NativeSelect className="w-48" aria-label={t(key)} value={prefs[key]} {...nativeSelectHandlers}>
              {Object.entries(codeThemes).map(([id, name]) => <NativeSelectOption key={id} value={id}>{name}</NativeSelectOption>)}
            </NativeSelect>)}</div>
        })}
        {toggle('lineNumbers', 'showLineNumbers')}
        {toggle('wrap', 'wrapLongLines')}
      </section>
      <section>
        <h3 className="mb-1 text-sm font-medium leading-5">{t('previewSectionTitle')}</h3>
        <p className="mb-3 text-[13px] leading-5 text-muted-foreground">{t('previewDescription')}</p>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,310px),1fr))] gap-3 [&>div]:min-w-0 [&>div]:overflow-hidden [&>div]:border [&>div]:border-solid [&>div]:border-border [&>div]:rounded-xl [&>div>div:first-child]:flex [&>div>div:first-child]:items-center [&>div>div:first-child]:justify-between [&>div>div:first-child]:gap-2 [&>div>div:first-child]:py-2 [&>div>div:first-child]:px-3 [&>div>div:first-child]:min-h-10 [&>div>div:first-child]:text-sm [&>div>div:first-child]:font-normal [&_small]:opacity-72 [&_.md-code-block]:m-0 [&_.md-code-block]:rounded-none [&_pre]:min-h-[6lh]">
          {modes.map(mode => (
            <div key={mode} data-code-theme={prefs[`${mode}Theme`]}>
              <div>{t(mode === 'light' ? 'previewLight' : 'previewDark')}
                {active.colorScheme === mode && <small>{t('previewBadge.active')}</small>}
              </div>
              <CodeBlock code={sample} lang="typescript" showHeader={false} lineNumbers={prefs.lineNumbers}
                wrap={prefs.wrap} copyLabel="" copiedLabel="" />
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
