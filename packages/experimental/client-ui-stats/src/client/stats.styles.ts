/** Tailwind utilities for stats. */
const styles = {
  root: `isolate [container:stats_/_inline-size] flex flex-col box-border h-full min-h-0
    [padding-bottom:calc(var(--dsh-composer-height,152px)_+_8px)] overflow-hidden text-foreground
    text-xs font-normal font-sans`,
  scroll: `relative box-border flex-1 h-full min-h-0 overflow-y-auto px-5 pt-0 pb-4 overscroll-y-none
    [@container_stats_(max-width:1023px)]:px-3 [@container_stats_(max-width:1023px)]:pt-0
    [@container_stats_(max-width:1023px)]:pb-4`,
  empty: 'px-0 py-6 text-muted-foreground',
  table: `ling-stats-table w-full table-fixed border-collapse [border-spacing:0] text-xs font-normal font-sans
    tabular-nums [&_col:nth-child(1)]:w-[13%] [&_col:nth-child(2)]:w-[15%] [&_col:nth-child(3)]:w-[13.5%]
    [&_col:nth-child(4)]:w-[5.5%] [&_col:nth-child(5)]:w-[5.5%] [&_col:nth-child(6)]:w-[6.5%]
    [&_col:nth-child(7)]:w-[6%] [&_col:nth-child(8)]:w-[6%] [&_col:nth-child(9)]:w-[7.5%]
    [&_col:nth-child(10)]:w-[6%] [&_col:nth-child(11)]:w-[15.5%]
    [&_td[data-column='context']:has(.ling-stats-num-delta)]:flex
    [&_td[data-column='context']:has(.ling-stats-num-delta)]:flex-col
    [&_td[data-column='context']:has(.ling-stats-num-delta)]:items-start
    [&_td[data-column='context']:has(.ling-stats-num-delta)]:justify-center
    [&_td[data-column='context']:has(.ling-stats-num-delta)]:h-auto
    [&_td[data-column='context']:has(.ling-stats-num-delta)]:[white-space:normal]
    [@container_stats_(max-width:1023px)]:block [@container_stats_(max-width:1023px)]:[&_thead]:block
    [@container_stats_(max-width:1023px)]:[&_tbody]:block [@container_stats_(max-width:1023px)]:[&_tfoot]:block
    [@container_stats_(max-width:1023px)]:[&_tr]:block [@container_stats_(max-width:1023px)]:[&_td]:block
    [@container_stats_(max-width:1023px)]:w-auto [@container_stats_(max-width:1023px)]:[&_colgroup]:hidden
    [@container_stats_(max-width:1023px)]:[&_thead]:hidden [@container_stats_(max-width:1023px)]:[&_tr]:grid
    [@container_stats_(max-width:1023px)]:[&_tr]:[grid-template-columns:repeat(12,minmax(0,1fr))]
    [@container_stats_(max-width:1023px)]:[&_tr]:items-start [@container_stats_(max-width:1023px)]:[&_tr]:gap-x-2
    [@container_stats_(max-width:1023px)]:[&_tr]:gap-y-[5px]
    [@container_stats_(max-width:1023px)]:[&_tr>td]:min-w-0 [@container_stats_(max-width:1023px)]:[&_tr>td]:h-auto
    [@container_stats_(max-width:1023px)]:[&_tr>td]:p-0 [@container_stats_(max-width:1023px)]:[&_tr>td]:border-0
    [@container_stats_(max-width:1023px)]:[&_tr>td]:[background:none]
    [@container_stats_(max-width:1023px)]:[&_tr>td]:shadow-none
    [@container_stats_(max-width:1023px)]:[&_tr>td]:overflow-visible
    [@container_stats_(max-width:1023px)]:[&_tr>td]:text-clip
    [@container_stats_(max-width:1023px)]:[&_tr>td]:[white-space:normal]
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]]:flex
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]]:flex-col
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]]:gap-px
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]]:[grid-column:span_3]
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]]:tabular-nums
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:[content:attr(data-label)]
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:text-muted-foreground
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:text-xs [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:font-normal [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:font-sans
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:font-normal
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column]::before]:wrap-anywhere
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column='time']]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column='time']]:flex-row
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column='time']]:items-center
    [@container_stats_(max-width:1023px)]:[&_tr>td[data-column='time']]:gap-2
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(1)]:w-[10.575%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(2)]:w-[14.4%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(3)]:w-[12.9%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(4)]:w-[6.67%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(5)]:w-[6.46%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(6)]:w-[6.25%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(7)]:w-[6.98%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(8)]:w-[7.08%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(9)]:w-[8.85%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(10)]:w-[7.08%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_col:nth-child(11)]:w-[12.75%]
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_td[data-column]:not([data-column='time'])]:pr-1
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[&_td[data-column]:not([data-column='time'])]:pl-1
    [@container_stats_(max-width:367px)]:[&_tr>td[data-column]:not([data-column='time'])]:[grid-column:span_4]`,
  thLeft: `sticky z-2 top-0 box-border px-2 py-1 [border-bottom:1px_solid_var(--border)]
    [background:var(--background)] [background-clip:padding-box]
    text-muted-foreground text-xs font-normal font-sans font-medium leading-[1.25]
    align-bottom [white-space:normal] text-left`,
  th: `sticky z-2 top-0 box-border px-2 py-1 [border-bottom:1px_solid_var(--border)]
    [background:var(--background)] [background-clip:padding-box]
    text-muted-foreground text-xs font-normal font-sans font-medium leading-[1.25]
    align-bottom [white-space:normal] text-left
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[.ling-stats-table_&]:pr-1
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[.ling-stats-table_&]:pl-1`,
  turnRow: `ling-stats-turn-row cursor-pointer [@container_stats_(max-width:1023px)]:px-3
    [@container_stats_(max-width:1023px)]:py-2.5 [@container_stats_(max-width:1023px)]:gap-y-1
    [@container_stats_(max-width:1023px)]:[border-top:1px_solid_var(--border)]
    [@container_stats_(max-width:1023px)]:[background:var(--background)]`,
  turnCell: `overflow-hidden text-ellipsis px-2 py-1.5 [border-top:1px_solid_var(--border)]
    [border-bottom:1px_solid_var(--border)] whitespace-nowrap font-semibold [white-space:normal]
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>&]:[grid-column:1_/_-1]`,
  turnMetric: `overflow-hidden text-ellipsis px-2 py-1.5 [border-top:1px_solid_var(--border)]
    [border-bottom:1px_solid_var(--border)] whitespace-nowrap font-semibold text-left`,
  turnDid: `overflow-hidden text-ellipsis px-2 py-1.5 [border-top:1px_solid_var(--border)]
    [border-bottom:1px_solid_var(--border)] whitespace-nowrap
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>&]:[grid-column:1_/_-1]`,
  promptCellTurn: `ling-stats-prompt-cell-turn overflow-hidden text-ellipsis px-2 py-1.5
    [border-top:1px_solid_var(--border)] [border-bottom:1px_solid_var(--border)]
    whitespace-nowrap [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>&]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[.ling-stats-turn-row>&]:flex
    [@container_stats_(max-width:1023px)]:[.ling-stats-turn-row>&]:items-center
    [@container_stats_(max-width:1023px)]:[.ling-stats-turn-row>&]:gap-1.5
    [@container_stats_(max-width:1023px)]:[&>span:not(.ling-stats-prompt-text):not(.ling-stats-prompt-clip)]:flex-none`,
  stepCount: 'text-muted-foreground font-normal',
  toggle: `[border-bottom:1px_dotted_var(--border)] text-muted-foreground text-xs font-normal font-sans
    font-normal`,
  rowToggle: 'p-0 text-left',
  older: `absolute top-2 right-5 left-5 z-3 flex justify-center pointer-events-none [&>*]:pointer-events-auto
    [@container_stats_(max-width:1023px)]:right-3 [@container_stats_(max-width:1023px)]:left-3`,
  olderStatus: 'text-muted-foreground text-xs font-normal font-sans',
  turnClock: 'text-muted-foreground font-normal whitespace-nowrap',
  stepRowClickable: 'cursor-pointer',
  stepRowError: '[background:color-mix(in_srgb,var(--destructive)_8%,transparent)]',
  stepCell: `ling-stats-step-cell box-border h-7.5 pl-5.5 pr-2 py-0 [border-bottom:1px_solid_var(--border)]
    [box-shadow:inset_2px_0_0_var(--border)] text-muted-foreground whitespace-nowrap
    [.ling-stats-event-row_&]:h-auto [.ling-stats-event-row_&]:min-h-7.5 [.ling-stats-event-row_&]:pt-1
    [.ling-stats-event-row_&]:pb-1 [.ling-stats-event-row_&]:overflow-hidden
    [.ling-stats-event-row_&]:[white-space:normal] [.ling-stats-compaction-row_&]:h-auto
    [.ling-stats-compaction-row_&]:min-h-7.5 [.ling-stats-compaction-row_&]:pt-1
    [.ling-stats-compaction-row_&]:pb-1 [.ling-stats-compaction-row_&]:overflow-hidden
    [.ling-stats-compaction-row_&]:[white-space:normal]
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row>&]:[grid-column:1_/_span_7]
    [@container_stats_(max-width:1023px)]:[.ling-stats-event-row>&]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[.ling-stats-compaction-row>&]:[grid-column:1_/_-1]`,
  stepMetric: `overflow-hidden text-ellipsis box-border h-7.5 px-2 py-0 [border-bottom:1px_solid_var(--border)]
    whitespace-nowrap text-left`,
  stepDid: `ling-stats-step-did overflow-hidden text-ellipsis box-border h-7.5 px-2 py-0
    [border-bottom:1px_solid_var(--border)] whitespace-nowrap
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>&]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[.ling-stats-event-row>&]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[.ling-stats-compaction-row>&]:[grid-column:1_/_-1]`,
  promptCell: `ling-stats-prompt-cell overflow-hidden text-ellipsis box-border h-7.5 px-2 py-0
    [border-bottom:1px_solid_var(--border)] whitespace-nowrap
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row>&]:[grid-column:8_/_span_5]
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row>&]:flex
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row>&]:justify-end
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row>&]:items-start
    [@container_stats_(max-width:1023px)]:[.ling-stats-event-row>&]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[.ling-stats-compaction-row>&]:[grid-column:1_/_-1]
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_.ling-stats-event-row>&:not([data-route])]:hidden`,
  compactionRow: `ling-stats-compaction-row [&_td]:[border-bottom:1px_solid_var(--border)]
    [&_td]:bg-popover [@container_stats_(max-width:1023px)]:pl-3.5
    [@container_stats_(max-width:1023px)]:pr-3 [@container_stats_(max-width:1023px)]:pt-1.5
    [@container_stats_(max-width:1023px)]:pb-2 [@container_stats_(max-width:1023px)]:gap-y-[3px]
    [@container_stats_(max-width:1023px)]:bg-popover
    [@container_stats_(max-width:1023px)]:[border-bottom:1px_solid_var(--border)]
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr&>td[data-missing='true']]:hidden`,
  eventRow: `ling-stats-event-row [&_td]:[border-bottom:1px_solid_var(--border)]
    [&_td]:bg-popover [@container_stats_(max-width:1023px)]:pl-3.5
    [@container_stats_(max-width:1023px)]:pr-3 [@container_stats_(max-width:1023px)]:pt-1.5
    [@container_stats_(max-width:1023px)]:pb-2 [@container_stats_(max-width:1023px)]:gap-y-[3px]
    [@container_stats_(max-width:1023px)]:bg-popover
    [@container_stats_(max-width:1023px)]:[border-bottom:1px_solid_var(--border)]
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_&>td:not(.ling-stats-step-cell):not(.ling-stats-prompt-cell):not(.ling-stats-step-did)]:hidden`,
  compactionTag: `inline-block mr-1.5 px-1 py-0 [border:1px_solid_var(--border)] rounded-sm
    text-muted-foreground text-xs font-normal font-sans [.ling-stats-row-tag-when_&]:max-w-full
    [.ling-stats-row-tag-when_&]:mr-0 [.ling-stats-row-tag-when_&]:leading-[1.2]
    [.ling-stats-row-tag-when_&]:wrap-anywhere [.ling-stats-row-tag-when_&]:[white-space:normal]`,
  rowTagWhen: `ling-stats-row-tag-when inline-flex flex-wrap items-center [gap:2px_6px] max-w-full align-middle
    [.ling-stats-event-row_&]:max-w-full [.ling-stats-compaction-row_&]:max-w-full`,
  stepClock: '[.ling-stats-row-tag-when_&]:max-w-full [.ling-stats-row-tag-when_&]:wrap-anywhere text-foreground',
  stepWhen: `inline-flex flex-wrap items-center gap-1.5 gap-y-0 min-h-7.5 text-muted-foreground tabular-nums align-middle
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row_&]:flex-wrap
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row_&]:justify-end
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row_&]:gap-y-0
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row_&]:min-h-0
    [@container_stats_(max-width:1023px)]:[.ling-stats-step-row_&]:text-right`,
  stepGap: 'text-muted-foreground text-xs font-normal font-sans [white-space:normal]',
  stateRunning: 'ml-1.5 text-primary font-normal',
  stateWarn: 'ml-1.5 text-amber-500 font-normal',
  stateMuted: 'ml-1.5 text-muted-foreground font-normal',
  partialHint: 'text-amber-500 text-xs font-normal font-sans font-normal',
  detailHint: `text-muted-foreground text-xs font-normal font-sans font-normal
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[.ling-stats-table_&]:hidden`,
  promptText: `ling-stats-prompt-text inline-block max-w-full overflow-hidden text-foreground text-ellipsis align-bottom
    whitespace-nowrap [.ling-stats-prompt-clip_&]:flex-1 [.ling-stats-prompt-clip_&]:min-w-0
    [.ling-stats-prompt-clip_&]:[max-width:none]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[display:-webkit-box]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[-webkit-box-orient:vertical]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[-webkit-line-clamp:2]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[flex:0_1_auto]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:min-w-0
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[max-width:none]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:overflow-hidden
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:wrap-anywhere
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[vertical-align:initial]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-cell-turn_&]:[white-space:normal]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[display:-webkit-box]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[-webkit-box-orient:vertical]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[-webkit-line-clamp:2]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[flex:0_1_auto]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:min-w-0
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[max-width:none]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:overflow-hidden
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:wrap-anywhere
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[vertical-align:initial]
    [@container_stats_(max-width:1023px)]:[.ling-stats-prompt-clip_&]:[white-space:normal]`,
  promptClip: 'ling-stats-prompt-clip flex items-center gap-1 min-w-0 [&>span:not(.ling-stats-prompt-text)]:flex-none',
  triggerPill: `flex-none max-w-[70%] overflow-hidden text-ellipsis mr-1 px-1 py-0
    [border:1px_solid_var(--border)] rounded-sm text-muted-foreground
    text-xs font-normal font-sans whitespace-nowrap`,
  imagePill: `mr-0 bg-transparent cursor-pointer [.ling-stats-prompt-text+&]:ml-1 data-[state=failed]:text-destructive
    hover:bg-popover hover:text-foreground
    focus-visible:[outline:1px_solid_var(--primary)] focus-visible:outline-offset-1
    [@container_stats_(max-width:1023px)]:[.ling-stats-turn-row_&]:[max-width:none]`,
  imagePreview: 'ling-stats-image-preview flex flex-wrap gap-1.5 max-w-[284px]',
  imageThumb: `box-border w-19 h-19 p-0 overflow-hidden [&_img]:block [&_img]:w-full [&_img]:h-full [&_img]:object-cover
    [.ling-stats-image-preview[data-single='true']_&]:w-full
    [.ling-stats-image-preview[data-single='true']_&]:h-[180px]
    [.ling-stats-image-preview[data-single='true']_&_img]:object-contain
    hover:[border-color:var(--primary)]`,
  imageThumbStatus: `ling-stats-image-thumb-status box-border inline-flex flex-col items-center justify-center gap-1 w-19 min-h-19
    p-1 [border:1px_dashed_var(--border)] rounded-sm text-muted-foreground
    text-xs font-normal font-sans text-center [.ling-stats-image-preview[data-single='true']_&]:w-full
    data-[state=failed]:text-destructive`,
  chip: `[.ling-stats-image-thumb-status_&]:mr-0 inline-flex items-center gap-[5px] h-[19px] mr-2 px-1.5 py-0
    [font-weight:650] [@media(pointer:coarse)]:min-h-7 [@media(pointer:coarse)]:px-2.5
    [@media(pointer:coarse)]:py-0`,
  answerPreview: 'text-muted-foreground font-normal',
  didClip: 'inline-block max-w-full overflow-hidden text-ellipsis align-bottom whitespace-nowrap',
  toolName: 'text-[color:var(--stats-tool-color,var(--muted-foreground))] font-medium',
  didHint: 'text-muted-foreground',
  didSep: 'mx-1 my-0 text-muted-foreground',
  didStat: 'text-foreground',
  added: 'text-green-500',
  removed: 'text-destructive',
  countBadge: `inline-flex items-center h-[19px] mx-[3px] my-0 px-[5px] py-0 [border:1px_solid_var(--border)]
    rounded-sm bg-popover text-foreground text-xs [font-weight:650]
    leading-3.5 align-bottom`,
  failPill: `inline-flex items-center h-[19px] mr-1.5 px-1.5 py-0 rounded-sm
    [background:var(--destructive)] text-background text-xs
    [font-weight:650] leading-3.5 align-bottom`,
  pills: `flex flex-wrap items-center gap-1.5 max-w-[380px]
    [@container_stats_(max-width:1023px)]:[.ling-stats-turn-row_&]:[max-width:none]`,
  pill: `inline-flex items-center gap-[5px] h-[19px] px-1.5 py-0 [border:1px_solid_var(--border)]
    rounded-sm bg-popover text-foreground text-xs [font-weight:650]`,
  pillMuted: 'text-muted-foreground',
  dot: `inline-block w-1.5 h-1.5 rounded-full 
    [background:var(--stats-tool-color,var(--muted-foreground))]`,
  mix: `flex h-1 max-w-[380px] mt-[5px] rounded-sm bg-popover overflow-hidden
    [@container_stats_(max-width:1023px)]:[.ling-stats-turn-row_&]:[max-width:none]`,
  mixSegment: 'block [background:var(--stats-tool-color,var(--muted-foreground))]',
  tone0: '[--stats-tool-color:var(--primary)]',
  tone1: '[--stats-tool-color:var(--color-green-500)]',
  tone2: '[--stats-tool-color:var(--color-amber-500)]',
  tone3: '[--stats-tool-color:var(--destructive)]',
  tone4: '[--stats-tool-color:var(--primary)]',
  tone5: '[--stats-tool-color:var(--color-green-500)]',
  tone6: '[--stats-tool-color:var(--color-amber-500)]',
  tone7: '[--stats-tool-color:var(--muted-foreground)]',
  num: `inline-block min-w-15.5 tabular-nums text-left
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>td[data-column='context']_&]:min-w-0
    [@container_stats_(min-width:1024px)_and_(max-width:1279px)]:[.ling-stats-table_td[data-column='context']_&]:min-w-0`,
  numDelta: `ling-stats-num-delta inline-block min-w-0 text-xs font-normal font-sans tabular-nums text-left
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>td[data-column='context']_&]:min-w-0`,
  deltaUp: 'text-green-500',
  deltaDown: 'text-destructive',
  timeWrap: `flex items-center gap-2 w-full
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>td[data-column='time']_&]:[flex:1_1_0]
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>td[data-column='time']_&]:w-auto
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>td[data-column='time']_&]:min-w-0`,
  barTurn: `inline-block box-border flex-1 min-w-10 h-3.5 [border:1px_solid_var(--border)] rounded-sm
    bg-popover overflow-hidden align-middle`,
  barStep: `inline-block flex-1 min-w-8 h-1.5 rounded-sm bg-popover overflow-hidden
    align-middle`,
  barFill: 'flex h-full',
  barSegment: 'block h-full',
  barTtft: '[background:var(--primary)] opacity-50',
  barDecode: '[background:var(--primary)]',
  barTool: '[background:var(--color-amber-500)]',
  barRest: '[background:var(--muted-foreground)]',
  timeValue: 'min-w-14.5 tabular-nums text-left',
  timeRunning: 'min-w-14.5 text-primary tabular-nums text-left',
  moreCell: `px-2 pt-0.5 pb-2 text-muted-foreground text-xs font-normal font-sans leading-[1.9] [white-space:normal]
    [@container_stats_(max-width:1023px)]:[grid-column:1_/_-1] [@container_stats_(max-width:1023px)]:pl-3.5
    [@container_stats_(max-width:1023px)]:pr-3 [@container_stats_(max-width:1023px)]:pt-1
    [@container_stats_(max-width:1023px)]:pb-2.5`,
  moreText: 'mr-2.5',
  chipOn: `inline-flex items-center gap-[5px] h-[19px] mr-2 px-1.5 py-0 [border:1px_solid_var(--border)]
    rounded-sm bg-popover text-foreground cursor-pointer text-xs
    [font-weight:650] [border-color:var(--primary)]
    focus-visible:[outline:1px_solid_var(--primary)] focus-visible:outline-offset-1
    [@media(pointer:coarse)]:min-h-7 [@media(pointer:coarse)]:px-2.5 [@media(pointer:coarse)]:py-0`,
  detailCell: `pl-5.5 pr-2 pt-1.5 pb-3 [border-bottom:1px_solid_var(--border)]
    [box-shadow:inset_2px_0_0_var(--border)] text-sm font-normal font-sans
    [@container_stats_(max-width:1023px)]:[grid-column:1_/_-1] [@container_stats_(max-width:1023px)]:pl-3.5
    [@container_stats_(max-width:1023px)]:pr-3 [@container_stats_(max-width:1023px)]:pt-1.5
    [@container_stats_(max-width:1023px)]:pb-3
    [@container_stats_(max-width:1023px)]:[border-bottom:1px_solid_var(--border)]
    [@container_stats_(max-width:1023px)]:[box-shadow:inset_2px_0_0_var(--border)]`,
  answerSection: 'mb-2.5',
  answerBody: `overflow-auto max-h-[420px] p-2 rounded-sm bg-popover text-foreground
    [word-break:break-word]`,
  detailHead: 'flex items-center gap-1.5 mx-0 mt-0.5 mb-2',
  detailTitle: 'text-sm font-medium font-sans',
  detailActions: 'flex items-center gap-1.5 ml-auto',
  block: 'mb-2.5 [border:1px_solid_var(--border)] rounded-sm overflow-hidden',
  blockHead: `flex items-center gap-1.5 h-6.5 px-2 py-0 bg-popover
    text-xs font-normal font-sans`,
  blockHint: 'min-w-0 overflow-hidden text-muted-foreground text-ellipsis whitespace-nowrap',
  blockMeta: 'text-muted-foreground text-xs font-normal font-sans whitespace-nowrap',
  blockSub: 'px-2 pt-1 pb-0 text-muted-foreground text-xs font-normal font-sans',
  blockEmpty: 'block px-2 py-1.5 text-muted-foreground text-xs font-normal font-sans',
  copy: `h-4.5 ml-auto px-2 py-0 [@media(pointer:coarse)]:min-h-7 [@media(pointer:coarse)]:px-2.5
    [@media(pointer:coarse)]:py-0`,
  code: `box-border m-0 px-2 py-1.5 max-h-[320px] overflow-auto 
    text-xs font-normal font-mono
    [tab-size:2] whitespace-pre`,
  codeWrap: 'ling-stats-code-wrap whitespace-pre-wrap wrap-anywhere',
  codeLine: 'block whitespace-pre [.ling-stats-code-wrap_&]:whitespace-pre-wrap [.ling-stats-code-wrap_&]:wrap-anywhere',
  diffAdd: `block whitespace-pre [.ling-stats-code-wrap_&]:whitespace-pre-wrap [.ling-stats-code-wrap_&]:wrap-anywhere
    text-green-500`,
  diffDel: `block whitespace-pre [.ling-stats-code-wrap_&]:whitespace-pre-wrap [.ling-stats-code-wrap_&]:wrap-anywhere
    text-destructive`,
  toolbar: `flex items-center gap-2 mx-5 mt-2 mb-0 px-0 py-2 [border-top:1px_solid_var(--border)]
    text-xs font-normal font-sans [@container_stats_(max-width:1023px)]:flex-wrap
    [@container_stats_(max-width:1023px)]:mx-3 [@container_stats_(max-width:1023px)]:mt-2
    [@container_stats_(max-width:1023px)]:mb-0 [@container_stats_(max-width:1023px)]:gap-x-2
    [@container_stats_(max-width:1023px)]:gap-y-1.5`,
  controls: `ml-auto flex items-center gap-2 gap-y-1.5 flex-wrap [@container_stats_(max-width:1023px)]:hidden
    [@container_stats_(max-width:1023px)]:data-[open=true]:flex
    [@container_stats_(max-width:1023px)]:data-[open=true]:[flex:1_1_100%]
    [@container_stats_(max-width:1023px)]:data-[open=true]:ml-0`,
  control: 'inline-flex items-center gap-2 min-w-0',
  actions: 'flex flex-none items-center [@container_stats_(max-width:1023px)]:[order:-2]',
  optionsToggle: `hidden items-center gap-0.5 [&_svg]:[transition:transform_120ms_ease]
    [&[aria-expanded='true']_svg]:[transform:rotate(180deg)] motion-reduce:[&_svg]:transition-none
    [@container_stats_(max-width:1023px)]:inline-flex [@container_stats_(max-width:1023px)]:[order:-1]`,
  controlLabel: 'text-muted-foreground whitespace-nowrap',
  contextMode: 'flex-none',
  totalsRow: `[&_td]:[border-top:1px_solid_var(--border)] [&_td]:[background:var(--background)]
    [&_td]:font-semibold [@container_stats_(max-width:1023px)]:mt-2 [@container_stats_(max-width:1023px)]:px-3
    [@container_stats_(max-width:1023px)]:py-2.5
    [@container_stats_(max-width:1023px)]:[border-top:1px_solid_var(--border)]
    [@container_stats_(max-width:1023px)]:[background:var(--background)]
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr&>td:empty]:hidden`,
  totalsLabel: `text-foreground font-semibold
    [@container_stats_(max-width:1023px)]:[.ling-stats-table_tr>&]:[grid-column:1_/_-1]`,
  totalsMeta: 'text-muted-foreground font-normal',
  button: `px-2.5 py-1 [@container_stats_(max-width:1023px)]:whitespace-nowrap [@media(pointer:coarse)]:min-h-8.5
    [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:py-1.5`,
  buttonOff: `px-2.5 py-1 [border:1px_solid_var(--border)] rounded-sm bg-transparent text-muted-foreground
    cursor-default text-xs [@container_stats_(max-width:1023px)]:whitespace-nowrap
    [@media(pointer:coarse)]:min-h-8.5 [@media(pointer:coarse)]:px-3 [@media(pointer:coarse)]:py-1.5`,
  stepRow: `ling-stats-step-row [@container_stats_(max-width:1023px)]:pl-3.5 [@container_stats_(max-width:1023px)]:pr-3
    [@container_stats_(max-width:1023px)]:pt-[7px] [@container_stats_(max-width:1023px)]:pb-2
    [@container_stats_(max-width:1023px)]:gap-y-1
    [@container_stats_(max-width:1023px)]:[box-shadow:inset_2px_0_0_var(--border)]
    [@container_stats_(max-width:1023px)]:[border-bottom:1px_solid_var(--border)]`,
}

export default styles
