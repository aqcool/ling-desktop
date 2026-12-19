/** Read-only help stays local to Settings and never changes the selected preset. */
import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, ReactNode } from 'react'
import type { TranslateNS } from '@deepseek-ai/dsh-client-ui-slots/client'
import {
  DialogContent, Dialog, DialogTitle, UiButton, IconCloseOutlineRegular, IconListPenOutlineRegular, MarkdownText,
  SegmentedTabs, Tag,
} from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { AgentPresetSettingsKey } from './locales.ts'

export type PresetGuidePage = 'explanation' | 'usage'

/** Locale references for one known, shipped preset. */
interface PresetGuide {
  name: AgentPresetSettingsKey
  intro: AgentPresetSettingsKey
  explanation: AgentPresetSettingsKey
  usage: AgentPresetSettingsKey
}

const guides = new Map<string, PresetGuide>([
  ['standard', { name: 'presetStandardName', intro: 'guideStandardIntro', explanation: 'guideStandardExplanation', usage: 'guideStandardUsage' }],
  ['chat', { name: 'presetChatName', intro: 'guideChatIntro', explanation: 'guideChatExplanation', usage: 'guideChatUsage' }],
  ['ptc', { name: 'presetPtcName', intro: 'guidePtcIntro', explanation: 'guidePtcExplanation', usage: 'guidePtcUsage' }],
  ['minimal', { name: 'presetMinimalName', intro: 'guideMinimalIntro', explanation: 'guideMinimalExplanation', usage: 'guideMinimalUsage' }],
  ['cordis', { name: 'presetCordisName', intro: 'guideCordisIntro', explanation: 'guideCordisExplanation', usage: 'guideCordisUsage' }],
])

/**
 * Look up help only for known, shipped presets.
 * @param id - preset identifier from the roster.
 * @param trust - roster source; custom presets own their capability claims.
 * @returns the shipped guide, or undefined for unknown and custom presets.
 */
export function presetGuide(id: string, trust: string): PresetGuide | undefined {
  return trust === 'system' ? guides.get(id) : undefined
}

/** Keep keyboard focus inside a preset reader while Tab moves through its controls.
 * @param event Keyboard event from the active reader.
 */
export function trapPresetReaderTab(event: KeyboardEvent<HTMLDivElement>): void {
  if (event.key !== 'Tab') return
  const targets = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
    'button:not([disabled]):not([tabindex="-1"]), [tabindex="0"]',
  )).filter(element => !element.closest('[hidden]'))
  const first = targets[0]
  const last = targets[targets.length - 1]
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault()
    first?.focus()
  }
}

/** Curated usage dictionaries contain only level-three example sections. */
function GuideUsage({ text, t }: {
  text: string
  t: TranslateNS<'settings.agentPreset'>
}): ReactNode {
  const labels = {
    code: { copyLabel: t('guideCopy'), copiedLabel: t('guideCopied'), toolbarLabels: { codeLabel: t('codeBlock.title'), wrapLabel: t('codeBlock.wrap'), unwrapLabel: t('codeBlock.unwrap') } },
    footnotes: t('guideFootnotes'),
  }
  return text.split(/(?=^### )/m).map((section) => {
    const headingEnd = section.indexOf('\n')
    const title = section.slice(4, headingEnd)
    return (
      <section key={title} className="not-first:mt-7">
        <div className="flex flex-wrap items-center gap-y-2 gap-x-2.5 mb-2">
          <h3>{title}</h3>
          <Tag tone="neutral" className="shrink-0 gap-1">
            <IconListPenOutlineRegular size={12} />
            {t('guideExampleTask')}
          </Tag>
        </div>
        <MarkdownText text={section.slice(headingEnd + 1)} labels={labels} />
      </section>
    )
  })
}

/**
 * Open read-only help without changing the selected preset.
 * @param props - localized guide, initial page, and close callback.
 * @returns the modal reader with independent scroll positions for each page.
 */
export function PresetGuideDialog({ guide, initialPage, t, onClose }: {
  guide: PresetGuide
  initialPage: PresetGuidePage
  t: TranslateNS<'settings.agentPreset'>
  onClose: () => void
}): ReactNode {
  const [page, setPage] = useState(initialPage)
  const guideId = useId()
  const content = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    content.current?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]')?.focus()
  }, [])

  // This reader sits above Settings. Keep keyboard navigation in the reader,
  // and let Escape dismiss only this layer before returning to its trigger.
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    } else trapPresetReaderTab(event)
  }

  return (
    <Dialog open onOpenChange={onClose}>
      <DialogContent aria-label={t(guide.name)} aria-describedby={undefined} showCloseButton={false} className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden gap-0 p-0 box-border w-[min(640px,100%)] h-[min(600px,100%)] max-h-full p-0 gap-0">
        <DialogTitle asChild><span className="sr-only">{t(guide.name)}</span></DialogTitle>
        <div ref={content} className="flex flex-col min-h-0 h-full" role="presentation" onKeyDownCapture={onKeyDown}>
          <div className="flex-none pt-6 pr-6 pb-5 pl-7">
            <div className="flex items-center justify-between gap-4">
              <h2 className="m-0 text-xl leading-7 font-semibold">{t(guide.name)}</h2>
              <UiButton type="button" variant="ghost" size="icon-sm" className="min-h-8" aria-label={t('close')} onClick={onClose}>
                <IconCloseOutlineRegular size={18} />
              </UiButton>
            </div>
            <p className="mt-2 mb-0 mx-0 text-sm leading-5.5 text-muted-foreground">{t(guide.intro)}</p>
          </div>
          <SegmentedTabs<PresetGuidePage>
            className="flex-none mt-0 mx-7 mb-[22px]"
            label={t('guideSections')}
            value={page}
            onChange={setPage}
            items={[
              { value: 'explanation', label: t('modeExplanation'), id: `${guideId}-explanation-tab`, panelId: `${guideId}-explanation-panel` },
              { value: 'usage', label: t('howToUse'), id: `${guideId}-usage-tab`, panelId: `${guideId}-usage-panel` },
            ]}
          />
          {(['explanation', 'usage'] as const).map(section => (
            <div
              key={section}
              id={`${guideId}-${section}-panel`}
              role="tabpanel"
              aria-labelledby={`${guideId}-${section}-tab`}
              className="flex-1 min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] pt-0 pr-6 pb-6 pl-7 text-base text-foreground [overflow-wrap:anywhere] focus-visible:outline-[length:3px] focus-visible:outline-solid focus-visible:outline-[var(--ring,var(--primary))] focus-visible:outline-offset-[-2px] [&_h3]:mt-7 [&_h3]:mx-0 [&_h3]:mb-2.5 [&_h3]:text-base [&_h3]:leading-6 [&_h3]:font-semibold [&_h3:first-child]:mt-0 [&_p]:mt-0 [&_p]:mx-0 [&_p]:mb-4 [&_p]:text-base [&_p]:leading-[1.625] [&_p]:text-foreground [&_blockquote]:mt-2.5 [&_blockquote]:mx-0 [&_blockquote]:mb-[14px] [&_blockquote]:py-[14px] [&_blockquote]:px-4 [&_blockquote]:border-0 [&_blockquote]:rounded-lg [&_blockquote]:bg-muted [&_blockquote_p]:m-0 [&_blockquote_p]:text-foreground data-[guide-page=usage]:[&_p]:mb-3 data-[guide-page=usage]:[&_p]:text-sm data-[guide-page=usage]:[&_p]:leading-5.5 data-[guide-page=usage]:[&_p]:text-muted-foreground data-[guide-page=usage]:[&_h3]:m-0 data-[guide-page=usage]:[&_blockquote]:my-2 data-[guide-page=usage]:[&_blockquote]:mx-0 data-[guide-page=usage]:[&_blockquote]:py-3 data-[guide-page=usage]:[&_blockquote]:px-4 data-[guide-page=usage]:[&_blockquote_p]:m-0 data-[guide-page=usage]:[&_blockquote_p]:text-base data-[guide-page=usage]:[&_blockquote_p]:leading-6.5 data-[guide-page=usage]:[&_blockquote_p]:text-foreground"
              data-guide-page={section}
              hidden={page !== section}
              tabIndex={0}
            >
              {section === 'usage'
                ? <GuideUsage text={t(guide.usage)} t={t} />
                : (
                  <MarkdownText
                    text={t(guide.explanation)}
                    labels={{
                      code: { copyLabel: t('guideCopy'), copiedLabel: t('guideCopied'), toolbarLabels: { codeLabel: t('codeBlock.title'), wrapLabel: t('codeBlock.wrap'), unwrapLabel: t('codeBlock.unwrap') } },
                      footnotes: t('guideFootnotes'),
                    }}
                  />
                )}
            </div>
          ))}
        </div>

      </DialogContent>
    </Dialog>
  )
}
