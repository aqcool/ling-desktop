import styles from './timeline.styles.ts'
import type { ReactNode } from 'react'
import { UiButton, IconChevronLeftOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { PropsLocale } from '@deepseek-ai/dsh-client-ui-slots/client'

/** A compact back control sits beside the detail title in both task and report views. */
export function DetailHeader({
  title,
  back,
  children,
  t,
}: {
  title: string
  back: () => void
  children?: ReactNode
} & PropsLocale<'timeline'>): ReactNode {
  return (
    <header className={styles.timelineDetailHeader}>
      <UiButton type="button" variant="ghost"
        className={styles.timelineIconButton}
        aria-label={t('back')}
        title={t('back')}
        data-detail-back
        onClick={back}>
        <IconChevronLeftOutlineRegular size={18} />
      </UiButton>
      <h2>{title}</h2>
      {children}
    </header>
  )
}
