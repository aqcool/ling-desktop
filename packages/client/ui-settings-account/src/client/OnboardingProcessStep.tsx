/** Work-detail choices with radio-group keyboard navigation. */
import { useCallback, type KeyboardEvent, type Ref } from 'react'
import { UiButton, RadioGroup, RadioGroupItem, UiLabel, loopMotion } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { OnboardingProcess } from '../onboarding-settings.ts'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import compactIcon from './assets/onboarding-compact.svg'
import standardIcon from './assets/onboarding-standard.svg'
import detailedIcon from './assets/onboarding-detailed.svg'
import css from './DesktopOnboarding.styles.ts'

const options = [
  { value: 'compact', titleKey: 'onboardingCompact', descriptionKey: 'onboardingCompactDescription', icon: compactIcon, size: 40 },
  { value: 'standard', titleKey: 'onboardingStandard', descriptionKey: 'onboardingStandardDescription', icon: standardIcon, size: 36 },
  { value: 'detailed', titleKey: 'onboardingDetailed', descriptionKey: 'onboardingDetailedDescription', icon: detailedIcon, size: 36 },
] as const

/** @param props - selected detail, localized copy and persistence callbacks. @returns the process step. */
export function OnboardingProcessStep({ t, heading, busy, process, onSelect, onComplete }: Pick<DesktopOnboardingProps, 't'> & {
  heading: Ref<HTMLHeadingElement>
  busy: boolean
  process: OnboardingProcess | null
  onSelect: (value: OnboardingProcess) => void
  onComplete: () => void
}) {
  const onKeyDown = (event: KeyboardEvent, value: OnboardingProcess) => {
    if (busy) return
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (direction === 0) return
    event.preventDefault()
    const nextIndex = (options.findIndex(option => option.value === value) + direction + options.length) % options.length
    const next = options[nextIndex as 0 | 1 | 2]
    onSelect(next.value)
    event.currentTarget.closest('[role="radiogroup"]')
      ?.querySelector<HTMLButtonElement>(`[data-process="${next.value}"]`)?.focus()
  }
  const completeStep = useCallback((): void => { if (!busy) onComplete() }, [busy, onComplete])
  return <div className={`${css.content} ${css.process}`}>
    <div className={css.copy}>
      <h1 id="desktop-onboarding-title" ref={heading} tabIndex={-1}>{t('onboardingProcess')}</h1>
      <p className={css.subtitle}>{t('onboardingProcessDescription')}</p>
    </div>
    <RadioGroup value={process ?? ''} className={css.processCards} aria-labelledby="desktop-onboarding-title">
      {options.map((option) => {
        const selectProcess = {
          onClick: () => { if (!busy) onSelect(option.value) },
          onKeyDown: (event) => { onKeyDown(event, option.value) },
        } satisfies Pick<React.ComponentProps<typeof RadioGroupItem>, 'onClick' | 'onKeyDown'>
        return <UiLabel key={option.value} data-process-card={option.value}
          ref={process === option.value ? sweep : undefined} className={`${css.card} ${process === option.value ? css.selected : ''}`}>
          <RadioGroupItem value={option.value} data-process={option.value} aria-disabled={busy}
            className="absolute right-4 top-4" {...selectProcess} />
          <span className={css.processIcon}><img src={option.icon} width={option.size} height={option.size} alt="" /></span>
          <span className={css.cardTitle}>{t(option.titleKey)}</span>
          <span className={css.cardDescription}>{t(option.descriptionKey)}</span>
        </UiLabel>
      })}
    </RadioGroup>
    <div className={css.primaryAction}>{process !== null && <UiButton type="button" className={css.action} aria-disabled={busy} onClick={completeStep}>{t('onboardingEnter')}</UiButton>}</div>
  </div>
}

const sweep = loopMotion({ '--dsh-onboarding-border-angle': ['90deg', '450deg'] }, { duration: 14, ease: 'linear' })
