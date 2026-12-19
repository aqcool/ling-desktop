/** Tailwind utilities for ReviewPage. */
const styles = {
  root: '[container:forge-review_/_inline-size] h-full min-h-0',
  resource: `ling-review-page-resource flex flex-col bg-background text-foreground
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-5`,
  detail: `ling-review-page-detail [.ling-review-page-resource_&]:flex-auto flex flex-col min-w-0 min-h-0
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-page:not(.ling-review-page-page-detail)>&]:hidden`,
  page: `ling-review-page-page grid [grid-template-columns:minmax(260px,320px)_minmax(0,1fr)] h-full min-h-0
    text-foreground [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-5
    [@container_forge-review_(max-width:880px)]:[grid-template-columns:minmax(0,1fr)]`,
  pageListHidden: 'ling-review-page-page-list-hidden [grid-template-columns:minmax(0,1fr)]',
  list: `[.ling-review-page-page-list-hidden>&]:hidden flex flex-col min-w-0 min-h-0
    [border-right:1px_solid_var(--input)]
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-page>&]:[border-right:0]
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-page-detail>&]:hidden
    [[data-platform='darwin']_&]:[padding-top:min(var(--dsh-frame-top-clearance,0px),var(--dsh-frame-leading-clearance,0px))]`,
  listHeader: `flex items-center gap-1 pl-4 pr-3 pt-3.5 pb-2 [[data-platform='darwin']_&]:pt-[11px]
    [[data-platform='darwin']_&]:pb-[11px]`,
  listTitle: 'flex-1 m-0 text-base font-semibold leading-5.5',
  search: 'px-3 pt-0 pb-2 [&>span]:box-border [&>span]:w-full',
  listBody: 'flex-1 min-h-0 px-2 pt-0 pb-3 overflow-y-auto',
  iconButton: 'inline-flex flex-none items-center justify-center w-7 h-7 p-0',
  item: 'flex gap-2 w-full p-2 text-left [&[aria-current=\'true\']]:[background:var(--secondary)]',
  sectionHeader: 'flex items-center gap-1.5 w-full px-2 py-1.5',
  statusToggle: `inline-flex flex-none items-center justify-center w-7 h-7 ml-auto p-0 whitespace-nowrap
    [&[aria-expanded='true']]:bg-accent [&[aria-expanded='true']]:text-foreground`,
  labelMore: 'flex-none px-2 py-0  cursor-default',
  openUrl: `block w-full mb-2 px-2.5 py-2 overflow-hidden text-primary text-left text-ellipsis
    whitespace-nowrap`,
  repository: `focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1 flex [flex:1000_1_72px] min-w-0 max-w-max text-muted-foreground text-xs
    no-underline hover:text-primary`,
  iconButtonActive: 'text-primary',
  menuRow: 'flex gap-3 items-center justify-between min-w-0',
  menuCheck: 'flex-none text-foreground',
  menuNested: 'pl-4',
  menuValue: 'overflow-hidden text-muted-foreground text-xs text-ellipsis whitespace-nowrap',
  section: 'ling-review-page-section [.ling-review-page-section+&]:mt-2',
  sectionTitle: 'font-semibold',
  sectionCount: 'text-muted-foreground',
  chevron: '[transition:transform_120ms_ease]',
  chevronClosed: '[transform:rotate(-90deg)]',
  sectionEmpty: 'ml-6.5 mr-2 mt-0.5 mb-1.5 text-muted-foreground text-xs',
  sectionMore: 'ml-6.5 mr-2 mt-0.5 mb-1.5 text-muted-foreground text-xs',
  items: 'm-0 p-0 [list-style:none]',
  itemGlyph: 'inline-flex flex-none pt-0.5',
  itemText: 'flex flex-1 flex-col gap-0.5 min-w-0',
  itemTitle: '[display:-webkit-box] overflow-hidden [-webkit-box-orient:vertical] [-webkit-line-clamp:2] wrap-anywhere',
  itemMeta: `grid [grid-template-columns:minmax(0,1fr)_auto] items-start [gap:0_8px] min-w-0
    text-muted-foreground text-xs leading-4.5`,
  itemFacts: 'ling-review-page-item-facts flex flex-wrap gap-x-3 min-w-0 overflow-hidden',
  itemLine: 'flex [flex:0_1_auto] gap-1 min-w-0 whitespace-nowrap',
  itemName: 'flex [flex:0_1_auto] min-w-0',
  itemRepository: '[flex:0_1_auto] min-w-[2ch] overflow-hidden text-ellipsis',
  itemNumber: 'flex-none',
  itemAuthor: '[flex:0_100000_auto] min-w-[3ch] overflow-hidden text-ellipsis',
  itemTime: 'whitespace-nowrap',
  itemHint: `text-muted-foreground text-xs leading-4.5 whitespace-nowrap [.ling-review-page-item-facts>&]:relative
    [.ling-review-page-item-facts>&]:flex-none [.ling-review-page-item-facts>&::before]:absolute
    [.ling-review-page-item-facts>&::before]:[left:-8px]
    [.ling-review-page-item-facts>&::before]:text-muted-foreground
    [.ling-review-page-item-facts>&::before]:[content:'·'] data-[tone=error]:text-destructive
    data-[tone=success]:text-green-500
    [.ling-review-page-compact-card_&]:text-muted-foreground
    [.ling-review-page-compact-card_&[data-tone='error']]:text-destructive
    [.ling-review-page-compact-card_&[data-tone='success']]:text-green-500`,
  compactItem: `flex items-center gap-2 w-full h-8 px-2 py-0 text-left
    [&[aria-current='true']]:[background:var(--secondary)]`,
  compactGlyph: 'inline-flex flex-none',
  compactTitle: 'flex-1',
  compactTime: 'flex-none text-muted-foreground text-xs',
  compactCard: `ling-review-page-compact-card flex flex-col gap-1 max-w-[320px]
    text-muted-foreground text-xs leading-4.5`,
  compactCardTitle: 'text-foreground text-sm font-semibold wrap-anywhere',
  cardMeta: 'flex flex-wrap [gap:0_4px] min-w-0 text-muted-foreground',
  tabBadge: `min-w-4 h-4 px-1 py-0 box-border rounded-md [background:var(--primary)]
    text-primary-foreground text-xs font-semibold leading-4 text-center`,
  ellipsis: 'overflow-hidden text-ellipsis whitespace-nowrap',
  notice: `flex flex-col items-start gap-1.5 mx-1 mt-0.5 mb-2 px-2.5 py-2 rounded-sm
    [background:var(--card)] text-muted-foreground text-xs leading-4.5`,
  noticeCommand: `flex flex-wrap items-center gap-1.5 [&_code]:[font-family:var(--font-mono,ui-monospace,monospace)]
    [&_code]:wrap-anywhere`,
  noticeActions: 'flex flex-wrap gap-1.5',
  notices: 'pt-2.5 first:pt-1',
  skeletonHeader: 'flex items-center h-8 px-2 py-0',
  skeletonHeading: 'w-18 h-2.5',
  skeletonItem: 'ling-review-page-skeleton-item flex gap-2 p-2',
  skeletonCompact: 'flex items-center gap-2 h-8 px-2 py-0',
  skeletonGlyph: 'flex-none w-4 h-4 [.ling-review-page-skeleton-item_&]:mt-0.5',
  skeletonText: 'flex flex-1 flex-col min-w-0',
  skeletonBar: 'h-2.5 mx-0 my-[5px] [.ling-review-page-skeleton-row>&]:m-0',
  skeletonMeta: 'h-2 mt-[7px]',
  skeletonTime: 'flex-none w-7 h-2',
  skeletonChip: 'flex-none w-20.5 h-5.5 rounded-full ',
  skeletonRepository: '[flex:1000_1_72px] max-w-[236px] h-2.5',
  skeletonTitle: 'flex items-center h-7 mx-0 mt-2 mb-1 [&>span]:w-[62%] [&>span]:h-3.5',
  skeletonDetailMeta: 'flex items-center h-5 [&>span]:w-[46%] [&>span]:h-2',
  skeletonTab: 'inline-flex items-center h-5 px-2.5 py-2 [border-bottom:2px_solid_transparent] [&>span]:w-7 [&>span]:h-2.5',
  skeletonLines: 'flex flex-col [&>span]:h-2.5 [&>span]:mx-0 [&>span]:my-1.5 [&>i]:h-2.5',
  skeletonRow: 'ling-review-page-skeleton-row flex items-center gap-2 h-7.5 px-2 py-0',
  skeletonAvatar: 'flex-none w-5 h-5 rounded-full ',
  skeletonSummary: 'w-28 h-2.5 ml-auto',
  skeletonHeadless: 'pt-1',
  empty: 'flex flex-col items-center justify-center gap-1 px-4 py-8 text-muted-foreground text-center',
  centered: 'flex flex-col items-center justify-center gap-1 px-4 py-8 text-muted-foreground text-center h-full box-border',
  emptyTitle: 'm-0 text-foreground font-semibold',
  emptyHint: 'max-w-[420px] m-0 text-muted-foreground text-xs',
  actions: 'flex gap-2 mt-2',
  detailHeader: `ling-review-page-detail-header px-5 pt-3 pb-0 [border-bottom:1px_solid_var(--input)]
    [@container_forge-review_(max-width:880px)]:pr-3 [@container_forge-review_(max-width:880px)]:pl-3
    [[data-platform='darwin']_&]:pt-[9px]`,
  detailBar: `[container:forge-review-bar_/_inline-size] flex flex-wrap items-center gap-2 min-w-0 min-h-8
    [.ling-review-page-detail>&]:px-5 [.ling-review-page-detail>&]:pt-3 [.ling-review-page-detail>&]:pb-0
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-detail>&]:pr-3
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-detail>&]:pl-3
    [[data-platform='darwin']_.ling-review-page-page-list-hidden_.ling-review-page-detail-header>&]:[padding-left:max(0px,calc(var(--dsh-frame-leading-clearance,0px)_-_20px))]
    [[data-platform='darwin']_.ling-review-page-page-list-hidden_.ling-review-page-detail>&]:[padding-left:max(20px,var(--dsh-frame-leading-clearance,0px))]
    [@container_forge-review_(max-width:880px)]:[[data-platform='darwin']_.ling-review-page-page-detail_.ling-review-page-detail-header>&]:[padding-left:max(0px,calc(var(--dsh-frame-leading-clearance,0px)_-_12px))]
    [@container_forge-review_(max-width:880px)]:[[data-platform='darwin']_.ling-review-page-page-detail_.ling-review-page-detail>&]:[padding-left:max(12px,var(--dsh-frame-leading-clearance,0px))]
    [[data-platform='darwin']_.ling-review-page-detail>&]:pt-[9px]
    [[data-platform='darwin']_.ling-review-page-detail-header>&]:pb-[3px]`,
  backButton: 'hidden [@container_forge-review_(max-width:880px)]:inline-flex',
  stateChip: `inline-flex flex-none items-center gap-1 pl-2 pr-2.5 py-0.5 
    data-[tone=open]:[background:color-mix(in_srgb,var(--color-green-500)_12%,transparent)]
    data-[tone=open]:text-green-500
    data-[tone=merged]:[background:color-mix(in_srgb,var(--color-green-500)_12%,transparent)]
    data-[tone=merged]:text-green-500
    data-[tone=closed]:[background:color-mix(in_srgb,var(--destructive)_12%,transparent)]
    data-[tone=closed]:text-destructive`,
  stateChipButton: `border-0 [font:inherit] cursor-pointer disabled:cursor-default disabled:opacity-60
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1 
    [@media(hover:hover)]:[&[aria-expanded='true']]:bg-accent`,
  repositoryName: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  number: 'flex-none ml-1',
  labelsSlot: '[flex:1_1_0] min-w-9',
  labels: 'relative flex gap-1 min-w-0 overflow-hidden',
  label: `flex-none px-2 py-0 [border:1px_solid_var(--border)] rounded-full 
    text-muted-foreground text-xs leading-4.5 whitespace-nowrap data-[hidden]:absolute
    data-[hidden]:invisible`,
  headerActions: 'flex flex-none items-center gap-2 ml-auto',
  linkActions: 'flex items-center gap-0.5 [@container_forge-review-bar_(max-width:719px)]:hidden',
  copied: 'text-green-500',
  moreAction: 'hidden [@container_forge-review-bar_(max-width:719px)]:inline-flex',
  primary: 'contents [@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:hidden',
  readyAction: 'h-8 px-3.5 py-0',
  detailTitle: 'mx-0 mt-2 mb-1 text-xl font-semibold leading-7 wrap-anywhere',
  detailMeta: 'flex flex-wrap [gap:0_6px] text-muted-foreground text-xs',
  branches: '[font-family:var(--font-mono,ui-monospace,monospace)] wrap-anywhere',
  headerFold: `grid [grid-template-rows:1fr]
    [@container_forge-review_(max-width:880px)]:[transition:grid-template-rows_150ms_var(--ease-in-out)]
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:[grid-template-rows:0fr]
    motion-reduce:transition-none`,
  headerFoldBody: `min-h-0 [@container_forge-review_(max-width:880px)]:overflow-hidden
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:invisible
    [@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:[transition:visibility_0s_linear_150ms]
    motion-reduce:[.ling-review-page-detail-header[data-folded]_&]:transition-none`,
  foldToggle: 'hidden [@container_forge-review_(max-width:880px)]:inline-flex',
  tabRow: 'flex items-center gap-2 min-w-0 mt-2',
  tabs: 'flex [flex:0_1_auto] gap-1 min-w-0 overflow-x-auto [scrollbar-width:none]',
  tab: `inline-flex gap-1.5 items-center px-2.5 py-2 [border-bottom:2px_solid_transparent]
    [&[aria-selected='true']]:[border-bottom-color:var(--foreground)]
    [&[aria-selected='true']]:text-foreground [&[aria-selected='true']]:font-semibold
    focus-visible:[outline-offset:-2px]`,
  added: '[font-feature-settings:"case"] font-normal text-green-500',
  deleted: '[font-feature-settings:"case"] font-normal text-destructive',
  panelHost: 'relative flex flex-1 flex-col min-h-0',
  panel: 'flex-1 min-h-0 overflow-y-auto [container-type:size]',
  panelFill: 'flex flex-col overflow-hidden',
  changes: 'flex-1 min-h-0 [&[hidden]]:hidden',
  summary: `grid [grid-template-columns:minmax(0,1fr)] gap-6 items-start px-5 pt-4 pb-6
    [@container_forge-review_(max-width:880px)]:p-3`,
  summaryDocked: 'ling-review-page-summary-docked [grid-template-columns:minmax(0,1fr)_minmax(280px,340px)]',
  document: 'min-w-0',
  muted: 'text-muted-foreground',
  facts: `flex flex-col gap-3 min-w-0 [.ling-review-page-summary-docked>&]:sticky
    [.ling-review-page-summary-docked>&]:top-4
    [.ling-review-page-summary-docked>&]:[max-height:calc(100cqh_-_32px)]
    [.ling-review-page-summary-docked>&]:overflow-y-auto
    [.ling-review-page-summary-docked>&]:[scrollbar-width:thin]`,
  statusFloat: `absolute z-4 top-2 [inset-inline-end:12px] flex flex-col gap-3 box-border [width:min(340px,calc(100%_-_24px))]
    [max-height:calc(100%_-_16px)] p-2.5 overflow-auto rounded-lg
    [background:var(--background)] shadow-lg focus:outline-none`,
  activity: 'mt-6 pt-5 [border-top:1px_solid_var(--input)]',
  activityLines: 'flex flex-col gap-0.5 [margin:0_-8px]',
  activityLine: `flex items-start gap-2 box-border w-full min-w-0 px-2 py-[5px] border-0 
    [background:none] text-inherit [font:inherit] leading-5 text-left [button&]:cursor-pointer
    [button&:focus-visible]:[outline:3px_solid_var(--ring,var(--primary))]
    [button&:focus-visible]:outline-offset-1`,
  activityMore: 'mx-0 mt-1 mb-0 p-0 text-primary [.ling-review-page-activity-older>&]:m-0',
  activityNested: 'pl-8',
  activityGlyph: `inline-flex flex-none items-center h-5 text-muted-foreground
    data-[tone=success]:text-green-500 data-[tone=error]:text-destructive`,
  activityText: '[flex:0_1_auto] min-w-0 wrap-anywhere',
  activityActor: 'font-medium',
  activityRest: 'text-muted-foreground',
  activityTime: 'flex-none text-muted-foreground text-xs whitespace-nowrap',
  activityEnd: `inline-flex flex-none items-center h-5 ml-auto pl-2 text-muted-foreground text-xs
    whitespace-nowrap`,
  activitySha: '[font-family:var(--font-mono,ui-monospace,monospace)]',
  activityComment: `mx-2 my-1.5 px-3 py-2.5 [border:1px_solid_var(--input)]
    [border-radius:var(--radius-md,8px)]`,
  activityCommentHead: 'flex items-center gap-2 min-w-0 mb-1.5',
  activityTag: `px-1.5 py-0 rounded-full  [background:var(--card)]
    text-muted-foreground text-xs leading-4`,
  activityBody: `[&>[data-markdown-variant='compact']]:text-foreground
    [&>[data-markdown-variant='compact']_a]:text-primary`,
  activityClamp: 'max-h-30 overflow-hidden [mask-image:linear-gradient(to_bottom,black_60%,transparent)]',
  activityOlder: `ling-review-page-activity-older flex flex-wrap items-baseline [gap:0_8px] mx-0 mt-0 mb-2
    text-muted-foreground text-xs`,
  activityCompose: 'mt-3',
  activityComposer: `[border:1px_solid_var(--input)] [border-radius:var(--radius-md,8px)]
    [background:var(--background,transparent)] [transition:border-color_120ms_ease,box-shadow_120ms_ease]
    has-[textarea:focus-visible]:border-ring has-[textarea:focus-visible]:ring-[3px] has-[textarea:focus-visible]:ring-ring/50
    [&_textarea]:block [&_textarea]:box-border [&_textarea]:w-full [&_textarea]:min-h-19 [&_textarea]:max-h-[240px]
    [&_textarea]:px-3 [&_textarea]:pt-2.5 [&_textarea]:pb-1 [&_textarea]:border-0 [&_textarea:focus-visible]:ring-0
    [&_textarea]:resize-none [&_textarea]:[background:none] [&_textarea]:text-inherit [&_textarea]:[font:inherit]
    [&_textarea]:text-sm [&_textarea]:leading-5
    [&_textarea::placeholder]:text-muted-foreground motion-reduce:transition-none`,
  activityComposerFoot: 'flex items-center gap-2.5 pl-3 pr-1.5 py-1.5',
  activityComposerHint: `flex-1 min-w-0 overflow-hidden text-muted-foreground text-xs text-ellipsis
    whitespace-nowrap`,
  activityComposerKeys: 'flex-none text-muted-foreground text-xs',
  activitySend: 'flex-none min-w-14',
  activityError: 'mx-0 mt-1.5 mb-0 text-destructive text-xs',
  statusCard: `[border:1px_solid_var(--input)] [border-radius:var(--radius-md,8px)]
    data-[tone=error]:[border-color:transparent]
    data-[tone=error]:[background:color-mix(in_srgb,var(--destructive)_8%,transparent)]`,
  statusSection: '[border:1px_solid_var(--input)] [border-radius:var(--radius-md,8px)]',
  statusRows: '[--forge-row-lead:28px] [--forge-row-end:20px] relative grid [grid-template-columns:minmax(0,1fr)] p-1',
  statusHead: 'flex items-center gap-2 min-h-8.5 m-0 px-3 py-0 text-muted-foreground text-xs font-normal',
  statusSummary: `min-w-0 ml-auto overflow-hidden text-foreground text-ellipsis whitespace-nowrap
    data-[tone=error]:text-destructive data-[tone=success]:text-green-500`,
  statusList: 'px-1 pt-0 pb-1',
  statusLine: 'flex items-center gap-2 box-border w-full min-h-7.5 px-2 py-0 text-left',
  statusIcon: 'inline-flex flex-none justify-center w-5',
  statusLineButton: `cursor-pointer disabled:cursor-default disabled:opacity-50
    
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1`,
  statusFold: 'text-muted-foreground',
  statusAction: 'text-primary',
  statusAnchor: 'flex',
  placeholder: 'justify-center',
  listToggle: 'inline-flex [@container_forge-review_(max-width:880px)]:hidden',
  namedButton: `gap-1.5 w-auto pl-1.5 pr-2 py-0 [font:inherit] whitespace-nowrap
    [@container_forge-review-bar_(max-width:520px)]:w-7 [@container_forge-review-bar_(max-width:520px)]:p-0`,
  pageName: '[@container_forge-review-bar_(max-width:520px)]:hidden',
  navCount: `text-muted-foreground text-xs tabular-nums [&:not([data-wide])]:inline-block
    [&:not([data-wide])]:min-w-3.5 [&:not([data-wide])]:px-[3px] [&:not([data-wide])]:py-0
    [&:not([data-wide])]:rounded-full 
    [&:not([data-wide])]:[background:var(--primary)]
    [&:not([data-wide])]:text-primary-foreground [&:not([data-wide])]:text-xs
    [&:not([data-wide])]:leading-3.5 [&:not([data-wide])]:text-center`,
  visuallyHidden: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  chat: 'flex flex-1 flex-col min-h-0',
  chatBar: 'flex flex-wrap items-center gap-2 px-5 py-2.5 [border-bottom:1px_solid_var(--input)]',
  chatPrompts: 'flex flex-1 flex-wrap gap-1.5',
  chatActions: 'flex gap-1',
  conversation: 'flex flex-1 flex-col min-h-0',
  pageDetail: 'ling-review-page-page-detail',
}

export default styles
