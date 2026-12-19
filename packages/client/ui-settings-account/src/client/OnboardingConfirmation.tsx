/** Credit and setup confirmations with contained keyboard focus. */
import { DialogContent, Dialog, DialogTitle, UiButton, IconCloseOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { DesktopOnboardingProps } from './onboarding-contract.ts'
import css from './DesktopOnboarding.styles.ts'

/** The action requiring confirmation, including skipping directly from the credit page. */
export type OnboardingConfirmationKind = 'credit' | 'credit-skip' | 'skip'

/** @param props - confirmation action, localized copy and navigation callbacks. @returns a focus-contained dialog. */
export function OnboardingConfirmation({ kind, t, busy, canRecharge, onClose, onContinueSetup, onContinue, onRecharge, onSkip }:
  Pick<DesktopOnboardingProps, 't'> & {
    kind: OnboardingConfirmationKind
    busy: boolean
    canRecharge: boolean
    onClose: () => void
    onContinueSetup: () => void
    onContinue: () => void
    onRecharge: () => void
    onSkip: () => void
  }) {
  const credit = kind !== 'skip'
  const title = t(credit ? 'onboardingNoCreditTitle' : 'onboardingSkipTitle')
  return <Dialog open onOpenChange={onClose}>
    <DialogContent className="flex max-h-[calc(100dvh-48px)] flex-col overflow-hidden gap-0 p-0" aria-label={title} aria-describedby={undefined} showCloseButton={false} backdropBlur={false}>
      <DialogTitle asChild><span className="sr-only">{title}</span></DialogTitle>
      <div className={css.confirmation}>
        <div className={css.confirmationHeading}><h2>{title}</h2>
          <UiButton variant="ghost" size="icon-sm" type="button" className={css.confirmationClose} aria-label={t('close')} onClick={onClose}><IconCloseOutlineRegular size={14} /></UiButton>
        </div>
        <p>{t(credit ? 'onboardingNoCreditDescription' : 'onboardingSkipDescription')}</p>
        <div className={css.confirmationActions}>
          <UiButton type="button" variant="outline" className={css.dialogButton} disabled={busy} onClick={kind === 'credit-skip' ? onSkip : kind === 'credit' ? onContinue : onContinueSetup}>{t(credit ? 'onboardingUnderstood' : 'onboardingKeepSetting')}</UiButton>
          <UiButton type="button" className={css.dialogButton} disabled={busy || (credit && !canRecharge)} onClick={credit ? onRecharge : onSkip}>{t(credit ? 'onboardingGoTopUp' : 'onboardingEnter')}</UiButton>
        </div>
      </div>

    </DialogContent>
  </Dialog>
}
