// Legacy standalone trajectory cell retained for direct consumers and specs.

import {
  formatElapsedSeconds,
  type TrajectoryCellKind,
  type TrajectoryCellProps,
} from './trajectory-record.ts'
import type { TrajectoryKey, TrajectoryTranslate } from './locales.ts'

const TAG_CLASS: Record<TrajectoryCellKind, string> = {
  system: 'text-muted-foreground bg-muted',
  user: 'text-green-500 bg-[color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]',
  context: 'text-[color-mix(in_srgb,var(--color-green-500)_68%,var(--muted-foreground))] bg-[color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]',
  compacted: 'text-muted-foreground bg-muted',
  message: 'text-[color-mix(in_srgb,var(--primary)_60%,var(--destructive))] bg-[color-mix(in_srgb,color-mix(in_srgb,var(--primary)_55%,var(--destructive))_15%,var(--background))]',
  tool: 'text-amber-500 bg-[color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]',
  subtool: 'text-[color-mix(in_srgb,var(--color-amber-500)_62%,var(--muted-foreground))] bg-[color-mix(in_srgb,color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)_58%,var(--background))]',
}
const METRIC_CLASS = 'w-[71px] flex-none text-left text-sm font-normal font-sans whitespace-nowrap text-muted-foreground'

export { formatElapsedSeconds }
export type {
  AssistantMetricDetail,
  TrajectoryCellKind,
  TrajectoryCellProps,
} from './trajectory-record.ts'

/** Display label per kind (matches the design tags). */
const KIND_LABEL_KEY: Record<TrajectoryCellKind, TrajectoryKey> = {
  system: 'kind.system',
  user: 'kind.user',
  context: 'kind.context',
  compacted: 'kind.compacted',
  message: 'kind.message',
  tool: 'kind.tool',
  subtool: 'kind.sub',
}

/**
 * Render one trajectory step cell.
 * @param props - index, kind, text, time, and optional Message metrics.
 * @returns the cell element.
 */
export function TrajectoryCell({
  t,
  index,
  kind,
  text,
  inputDetail: _inputDetail,
  promptDetail: _promptDetail,
  previousPromptDetail: _previousPromptDetail,
  promptRebuilt: _promptRebuilt,
  promptMessageDetail: _promptMessageDetail,
  systemSectionsDetail: _systemSectionsDetail,
  outputDetail: _outputDetail,
  resultSeq: _resultSeq,
  thinkingDetail: _thinkingDetail,
  sourceBlocks: _sourceBlocks,
  outputBlocks: _outputBlocks,
  schemaDetail: _schemaDetail,
  assistantMetrics: _assistantMetrics,
  result: _result,
  callId: _callId,
  toolName: _toolName,
  isError: _isError,
  timeSeconds,
  startedAt: _startedAt,
  input,
  output,
  think,
  selected = false,
  className,
  ...rest
}: TrajectoryCellProps & { t: TrajectoryTranslate }) {
  const rootClass = [
    'box-border flex h-[38px] min-w-0 items-center gap-6 rounded-md border border-solid border-border bg-card pr-2 pl-5 data-[kind=subtool]:pl-7',
    selected ? 'border-transparent inset-ring-2 inset-ring-primary' : undefined,
    className,
  ].filter((c): c is string => c !== undefined).join(' ')
  const showMetrics = kind === 'message'
  return (
    <div className={rootClass} data-kind={kind} data-selected={selected || undefined} {...rest}>
      <span className="w-6 flex-none text-sm font-normal font-sans text-muted-foreground">#{index}</span>
      <span className="flex w-20 min-w-0 flex-none items-center">
        <span className={`box-border inline-flex h-[22px] max-w-full items-center rounded-sm px-1 text-sm font-medium font-sans whitespace-nowrap ${TAG_CLASS[kind]}`}>{t(KIND_LABEL_KEY[kind])}</span>
      </span>
      <span className="min-w-0 flex-1 truncate text-sm font-normal font-sans text-foreground">{text}</span>
      <span className="flex w-80 min-w-0 flex-none items-center justify-end gap-3">
        {showMetrics ? (
          <>
            <span className={METRIC_CLASS}>{input ?? ''}</span>
            <span className={METRIC_CLASS}>{output ?? ''}</span>
            <span className={METRIC_CLASS}>{think ?? ''}</span>
          </>
        ) : null}
        <span className={METRIC_CLASS}>{formatElapsedSeconds(timeSeconds, t)}</span>
      </span>
    </div>
  )
}
