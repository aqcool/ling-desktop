/** Built-in task recommendations under the empty task catalog; choosing one prefills a new Session. */
import { useCallback, useId, type ReactNode } from 'react'
import { UiButton, IconClockOutlineRegular, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-components/client'
import type { TaskManagerKey } from './task-manager-locales.ts'
import {
  BranchGlyph, CalendarCheckGlyph, CloudSunGlyph, DumbbellGlyph, IssueGlyph, NewspaperGlyph, PluginCheckGlyph,
  SunriseGlyph, type TileGlyphProps,
} from './RecommendationArtwork.tsx'

const RECOMMENDATIONS = [
  { id: 'dailyBrief', Glyph: SunriseGlyph },
  { id: 'weeklyReview', Glyph: CalendarCheckGlyph },
  { id: 'issueScan', Glyph: IssueGlyph },
  { id: 'pluginCompat', Glyph: PluginCheckGlyph },
  { id: 'topicTracking', Glyph: NewspaperGlyph },
  { id: 'branchCleanup', Glyph: BranchGlyph },
  { id: 'weather', Glyph: CloudSunGlyph },
  { id: 'workout', Glyph: DumbbellGlyph },
] as const satisfies readonly { readonly id: string; readonly Glyph: (props: TileGlyphProps) => ReactNode }[]

/** Props of the recommendation section. */
export interface ScheduleRecommendationsProps {
  /** Task-manager copy. */
  readonly t: (key: TaskManagerKey) => string
  /**
   * Start a new Session with a recommendation's request prefilled.
   * @param prompt - the recommendation's localized request.
   */
  readonly onUse: (prompt: string) => void
}

/** One recommendation tile, with the action that prefills a new Session from it. */
function RecommendationTile({ id, Glyph, baseId, t, onUse }: {
  readonly id: (typeof RECOMMENDATIONS)[number]['id']
  readonly Glyph: (props: TileGlyphProps) => ReactNode
  readonly baseId: string
  readonly t: (key: TaskManagerKey) => string
  readonly onUse: (prompt: string) => void
}) {
  const choose = useCallback((): void => { onUse(t(`recommend.${id}.prompt`)) }, [id, onUse, t])
  return (
    <li>
      <UiButton type="button" variant="ghost"
        className="group h-auto w-full items-start justify-start gap-3.5 p-3 text-left whitespace-normal"
        aria-label={t(`recommend.${id}.title`)}
        aria-describedby={`${baseId}-${id}-description ${baseId}-${id}-schedule`}
        onClick={choose}>
        <span className="flex size-10 shrink-0 items-center justify-center rounded-lg
          bg-muted text-primary">
          <Glyph className="size-5 group-hover:hidden group-focus-visible:hidden [&_[data-fill]]:fill-current/16" />
          <IconPlusOutlineRegular className="hidden size-[18px] group-hover:block group-focus-visible:block" size={18} />
        </span>
        <span className="flex min-w-0 flex-1 flex-col wrap-anywhere">
          <span className="font-medium leading-5.5">{t(`recommend.${id}.title`)}</span>
          <span id={`${baseId}-${id}-description`} className="mt-0.5 text-sm leading-5 text-muted-foreground">
            {t(`recommend.${id}.description`)}
          </span>
          <span id={`${baseId}-${id}-schedule`}
            className="mt-1.5 flex items-center gap-1.5 text-sm leading-5 text-muted-foreground">
            <IconClockOutlineRegular className="size-3.5" size={14} />
            {t(`recommend.${id}.schedule`)}
          </span>
        </span>
      </UiButton>
    </li>
  )
}

/**
 * Render the built-in recommendations as a two-column grid of tiles, each with
 * its title, description, and default run time.
 * @param props - copy and the prefill action.
 * @returns the section listing every recommendation.
 */
export function ScheduleRecommendations({ t, onUse }: ScheduleRecommendationsProps): ReactNode {
  const baseId = useId()
  return (
    <section className="@container mt-2" aria-labelledby={`${baseId}-heading`} data-testid="schedule-recommendations">
      <h2 id={`${baseId}-heading`}
        className="m-0 mb-1.5 px-3 text-sm leading-5 font-medium text-muted-foreground">
        {t('recommend.heading')}
      </h2>
      <ul className="m-0 grid list-none grid-cols-1 gap-x-4 gap-y-1 p-0 @[601px]:grid-cols-2">
        {RECOMMENDATIONS.map(({ id, Glyph }) => (
          <RecommendationTile key={id} id={id} Glyph={Glyph} baseId={baseId} t={t} onUse={onUse} />
        ))}
      </ul>
    </section>
  )
}
