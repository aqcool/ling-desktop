/** General Settings renders registered groups with shared headings and dividers. */
import { useId } from 'react'
import { Separator } from '@deepseek-ai/dsh-client-ui-components/client'
import type { ObservableSnapshot } from '@deepseek-ai/dsh-client-store'
import type { InjectFace, PropsLocale, PropsRenderSlots, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'

/** Winning group identities and resolved labels, in display order. */
export interface GeneralSectionInjected {
  hooks: { groups: ObservableSnapshot<readonly { id: string; label: string }[]> }
}

/** Page owner, localized title, group ledger snapshot, and group renderer. */
export type GeneralSectionComponentProps =
  PropsRuntime<'settings.section'> & PropsRenderSlots<'settings.general.group'> &
  PropsLocale<'settings'> & InjectFace<GeneralSectionInjected>

/**
 * Render the registered groups with consistent headings and row spacing.
 * @param props - page title, ordered group identities, and authorized group renderer.
 * @returns the General Settings page.
 */
export function GeneralSection({ renderSlot, useGroups, t }: GeneralSectionComponentProps) {
  const groups = useGroups(value => value)
  const headingId = useId()
  return (
    <div className="flex min-w-0 flex-col gap-8" data-slot="settings-general-section">
      <h2 className="m-0 text-2xl font-normal leading-8 text-foreground">{t('general.nav')}</h2>
      {groups.map((group) => {
        const id = `${headingId}-${encodeURIComponent(group.id)}`
        return (
          <section key={group.id} className="flex flex-col gap-3" aria-labelledby={id}>
            <h3 id={id} className="m-0 text-sm font-medium leading-5 text-foreground">{group.label}</h3>
            <div className="min-w-0
              [&_[data-slot^='settings.general.'][data-slot$='.item']>[data-slot-item]]:block
              [&_[data-slot^='settings.general.'][data-slot$='.item']>[data-slot-item]:not(:empty):has(~[data-slot-item]:not(:empty))]:border-b">
              <Separator />
              {renderSlot('settings.general.group', {}, { only: group.id })}
            </div>
          </section>
        )
      })}
    </div>
  )
}
