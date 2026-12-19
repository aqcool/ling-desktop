/** Tailwind utilities for timeline. */
const styles = {
  timelineToolUpdate: `[container-type:inline-size] [container-name:timeline-card] text-foreground
    text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-[1.5] [&_*]:box-border
    [&_:is(button,[role=button]):focus-visible]:[outline:2px_solid_var(--primary)]
    [&_:is(button,[role=button]):focus-visible]:outline-offset-2
    [@media(prefers-reduced-motion:reduce)]:animate-none! [@media(prefers-reduced-motion:reduce)]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:[scroll-behavior:auto]!`,
  timelineToolSummary: `flex items-center gap-2 min-w-0 ms-2 text-muted-foreground [&>span:first-child]:min-w-0
    [&>span:first-child]:overflow-hidden [&>span:first-child]:text-ellipsis [&>span:first-child]:whitespace-nowrap
    [&>span:last-child]:flex-none [&>span:last-child]:tabular-nums [&>span:last-child]:whitespace-nowrap`,
  timelineCardOpen: `inline-flex! items-center justify-center w-6! h-6! p-1! border-0! [background:none]!
    text-muted-foreground!`,
  timelineTaskCard: `ling-timeline-timeline-task-card ml-5.5 mr-0 mt-1.5 mb-3 [border:1px_solid_var(--border)]
    rounded-md [background:var(--sidebar)] overflow-hidden pt-3
    [@container_timeline-card_(max-width:600px)]:ms-0`,
  timelineCardHeading: `flex items-center justify-between gap-3 px-3.5 [&>strong]:flex [&>strong]:items-center [&>strong]:gap-1.5
    [&>strong]:min-w-0 [&>strong]:text-sm [&>strong]:font-medium [&>strong>svg]:flex-none
    [&>strong>svg]:text-muted-foreground [&>strong>span]:min-w-0 [&>strong>span]:overflow-hidden
    [&>strong>span]:text-ellipsis [&>strong>span]:whitespace-nowrap
    [@container_timeline-card_(max-width:600px)]:gap-2 [@container_timeline-card_(max-width:600px)]:px-3
    [@container_timeline-card_(max-width:600px)]:[&>strong]:text-xs
    [@container_timeline-card_(max-width:360px)]:flex-wrap
    [@container_timeline-card_(max-width:360px)]:[&>strong]:w-full`,
  timelineCardProgress: `flex items-baseline gap-2 flex-none tabular-nums whitespace-nowrap [&>svg]:self-center
    [&>svg]:text-muted-foreground [&>strong]:text-3xl [&>strong]:leading-7.5
    [&>strong]:font-medium [&>strong]:text-muted-foreground [&>strong:last-child]:text-foreground
    [.ling-timeline-timeline-task-card[data-increased=true]_&>strong:last-child]:[color:color-mix(in_srgb,var(--color-green-500)_70%,var(--foreground))]
    [&>strong>span]:text-sm [&>strong>span]:text-muted-foreground
    [@container_timeline-card_(max-width:600px)]:gap-[5px]
    [@container_timeline-card_(max-width:600px)]:[&>strong]:text-2xl
    [@container_timeline-card_(max-width:360px)]:ms-auto`,
  timelineCardMeta: `flex items-center justify-between gap-2 mx-3.5 mt-0.5 mb-2.5 text-xs leading-4.5 text-muted-foreground
    [&>span:first-child]:min-w-0 [&>span:first-child]:overflow-hidden [&>span:first-child]:text-ellipsis
    [&>span:first-child]:whitespace-nowrap [&>span:last-child]:flex-none [&>span:last-child]:whitespace-nowrap
    [&>span:last-child]:tabular-nums [@container_timeline-card_(max-width:600px)]:mx-3
    [@container_timeline-card_(max-width:600px)]:text-xs [@container_timeline-card_(max-width:360px)]:flex-wrap
    [@container_timeline-card_(max-width:360px)]:[&>span:last-child]:ms-auto`,
  timelineCardTasks: `[list-style:none] m-0 px-2 pt-1 pb-1.5 [border-top:1px_solid_var(--border)]
    [&>li+li]:[border-top:1px_solid_var(--border)]`,
  timelineCardTask: `ling-timeline-timeline-card-task flex items-center gap-2 w-full min-h-8 px-1.5 py-[5px] text-start
    [transition:background-color_120ms_ease] [@container_timeline-card_(max-width:600px)]:gap-1.5`,
  timelineCardStatus: `flex items-center justify-center flex-none w-3.5 text-muted-foreground
    [.ling-timeline-timeline-card-task[data-status=done]_&]:[color:color-mix(in_srgb,var(--color-green-500)_70%,var(--foreground))]
    [.ling-timeline-timeline-card-task[data-status=active]_&]:text-primary
    [.ling-timeline-timeline-card-task[data-status=blocked]_&]:text-amber-500`,
  timelineCardTaskCopy: `flex items-baseline gap-2 flex-1 min-w-0 overflow-hidden [&>span]:overflow-hidden [&>span]:text-ellipsis
    [&>span]:whitespace-nowrap [&>span:first-child]:flex-none [&>span:first-child]:max-w-[55%]
    [&>span:first-child]:text-xs [&>span:last-child]:min-w-0 [&>span:last-child]:flex-1
    [&>span:last-child]:text-xs [&>span:last-child]:text-muted-foreground
    [@container_timeline-card_(max-width:600px)]:gap-1.5
    [@container_timeline-card_(max-width:600px)]:[&>span:first-child]:text-xs
    [@container_timeline-card_(max-width:600px)]:[&>span:last-child]:text-xs`,
  timelineCardTaskProgress: `flex items-center gap-[5px] flex-none whitespace-nowrap text-xs tabular-nums text-muted-foreground
    [&>span:last-child]:text-foreground [@container_timeline-card_(max-width:600px)]:text-xs
    [@container_timeline-card_(max-width:360px)]:[&>span:first-child:not(:last-child)]:hidden
    [@container_timeline-card_(max-width:360px)]:[&>svg]:hidden`,
  timelineCardState: `flex-none text-xs text-muted-foreground whitespace-nowrap
    [.ling-timeline-timeline-card-task[data-status=blocked]_&]:px-1
    [.ling-timeline-timeline-card-task[data-status=blocked]_&]:py-0
    [.ling-timeline-timeline-card-task[data-status=blocked]_&]:rounded-sm
    [.ling-timeline-timeline-card-task[data-status=blocked]_&]:[background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]
    [.ling-timeline-timeline-card-task[data-status=blocked]_&]:text-foreground`,
  timelineCardMore: 'flex items-center justify-center gap-1.5 w-full min-h-8 [border-top:1px_solid_var(--border)]',
  timelineCardRaw: `ml-5.5 mr-0 mt-1.5 mb-3 max-h-[240px] overflow-auto whitespace-pre-wrap wrap-anywhere [font:inherit]
    text-xs`,
  timelineCardFailure: `ml-5.5 mr-0 mt-1.5 mb-3 max-h-[240px] overflow-auto whitespace-pre-wrap wrap-anywhere [font:inherit]
    text-xs text-destructive`,
  timelineCardInspect: 'ms-5.5',
  dshTimeline: `ling-timeline-dsh-timeline [--timeline-level:var(--chart-1)]
    [--timeline-border:color-mix(in_srgb,var(--muted-foreground)_35%,var(--border))]
    [--timeline-line:color-mix(in_srgb,var(--muted-foreground)_50%,var(--border))]
    [--timeline-status:var(--muted-foreground)] box-border h-full overflow-auto p-4 text-foreground
    text-[length:var(--dsh-content-font-size,var(--text-sm))] leading-[1.5] wrap-anywhere [&_*]:box-border
    [&_[data-level="0"]]:[--timeline-level:var(--chart-1)]
    [&_[data-level="1"]]:[--timeline-level:var(--color-green-500)]
    [&_[data-level="2"]]:[--timeline-level:var(--color-green-500)]
    [&_[data-level="3"]]:[--timeline-level:var(--color-amber-500)]
    [&_[data-level="4"]]:[--timeline-level:var(--destructive)]
    [&_[data-status=done]]:[--timeline-status:var(--color-green-500)]
    [&_[data-status=active]]:[--timeline-status:var(--primary,var(--primary))]
    [&_[data-status=blocked]]:[--timeline-status:var(--color-amber-500)]
    [&_[data-status=paused]]:[--timeline-status:var(--muted-foreground)]
    [&_[data-status=pending]]:[--timeline-status:var(--muted-foreground)] [&_h1]:[font:inherit]
    [&_h1]:font-medium [&_h1]:m-0 [&_h2]:[font:inherit] [&_h2]:font-medium [&_h2]:m-0 [&_h3]:[font:inherit]
    [&_h3]:font-medium [&_h3]:m-0 [&_h4]:[font:inherit] [&_h4]:font-medium [&_h4]:m-0
    [&_h4]:[margin-block:12px_4px] [&_p]:mx-0 [&_p]:my-2 [&_button]:[font:inherit] [&_button]:text-inherit
    [&_select]:[font:inherit] [&_select]:text-inherit [&_input]:[font:inherit] [&_input]:text-inherit
    [&_textarea]:[font:inherit] [&_textarea]:text-inherit [&_button]:cursor-pointer
    [&_:is(button,select,input,textarea)]:[transition:background-color_120ms_ease,border-color_120ms_ease,color_120ms_ease]
    [&_button:disabled]:cursor-default [&_button:disabled]:opacity-50
    [&_:is(button,select,input,textarea,a,summary):focus-visible]:[outline:2px_solid_var(--primary)]
    [&_:is(button,select,input,textarea,a,summary):focus-visible]:outline-offset-3 [&_select]:bg-background
    [&_select]:[border:1px_solid_var(--border)] [&_select]:rounded-md
    [&_select]:px-2 [&_select]:py-[5px] data-[detail]:flex data-[detail]:flex-col data-[detail]:overflow-hidden
    [&[data-detail]>[role=tabpanel]]:flex [&[data-detail]>[role=tabpanel]]:flex-col
    [&[data-detail]>[role=tabpanel]]:flex-1 [&[data-detail]>[role=tabpanel]]:min-h-0 [&_input[type=number]]:w-22
    [&_input[type=number]]:[border:1px_solid_var(--border)] [&_input[type=number]]:bg-background
    [&_input[type=number]]:rounded-md [&_input[type=number]]:px-2
    [&_input[type=number]]:py-[7px] [&_input[type=number]]:tabular-nums [&_input[type=number]]:text-foreground
    [@media(prefers-reduced-motion:reduce)]:animate-none! [@media(prefers-reduced-motion:reduce)]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:[scroll-behavior:auto]!`,
  timelineDock: `ling-timeline-timeline-dock [&_[data-status=done]]:[--timeline-status:var(--color-green-500)]
    [&_[data-status=active]]:[--timeline-status:var(--primary,var(--primary))]
    [&_[data-status=blocked]]:[--timeline-status:var(--color-amber-500)]
    [&_[data-status=paused]]:[--timeline-status:var(--muted-foreground)]
    [&_[data-status=pending]]:[--timeline-status:var(--muted-foreground)]
    box-border [width:calc(100%_-_2_*_var(--dsh-composer-side-clearance)_-_4_*_var(--dsh-composer-dock-inset))]
    mx-auto my-0 text-foreground text-sm leading-5 [&_*]:box-border
    [&_button:focus-visible]:[outline:2px_solid_var(--primary)] [&_button:focus-visible]:outline-offset-2
    [@media(prefers-reduced-motion:reduce)]:animate-none! [@media(prefers-reduced-motion:reduce)]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::before]:[scroll-behavior:auto]!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:animate-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:transition-none!
    [@media(prefers-reduced-motion:reduce)]:[&_*::after]:[scroll-behavior:auto]!`,
  timelineDockAction: `[transition:background-color_120ms_ease,border-color_120ms_ease,color_120ms_ease]
    [&_svg]:[transition:transform_180ms_ease] flex-none w-7 h-7 p-0 rounded-full 
    text-muted-foreground
    [body:has(.ling-timeline-dsh-timeline[data-timeline-dock-open=true])_.ling-timeline-timeline-dock[data-current-tree=true]_&_svg]:[transform:rotate(180deg)]`,
  timelineTaskTree: 'ling-timeline-timeline-task-tree animate-in',
  timelineDetailPage: 'ling-timeline-timeline-detail-page animate-in flex flex-col flex-1 min-h-0',
  timelineViewport: 'animate-in relative',
  timelineReturnNow: `animate-in [.ling-timeline-dsh-timeline_&]:absolute
    [.ling-timeline-dsh-timeline_&]:z-6 [.ling-timeline-dsh-timeline_&]:[inset-inline-end:18px]
    [.ling-timeline-dsh-timeline_&]:bottom-3 [.ling-timeline-dsh-timeline_&]:flex
    [.ling-timeline-dsh-timeline_&]:items-center [.ling-timeline-dsh-timeline_&]:gap-1.5
    [.ling-timeline-dsh-timeline_&]:px-3 [.ling-timeline-dsh-timeline_&]:py-[7px]`,
  timelineScroll: `focus-visible:[outline:2px_solid_var(--primary)] focus-visible:outline-offset-3
    [height:clamp(280px,55vh,560px)] overflow-y-auto overflow-x-hidden [scrollbar-gutter:stable] overscroll-contain
    [overflow-anchor:none] [border:1.25px_solid_var(--timeline-border)]
    [border-radius:0_0_var(--radius-md)_var(--radius-md)]`,
  timelineMuted: 'text-xs text-muted-foreground',
  timelineError: `text-xs px-3 py-2.5 [border:1px_solid_color-mix(in_srgb,currentColor_25%,transparent)]
    rounded-md [background:color-mix(in_srgb,currentColor_5%,transparent)]
    text-destructive`,
  timelineNotice: `text-xs px-3 py-2.5 [border:1px_solid_color-mix(in_srgb,currentColor_25%,transparent)]
    rounded-md [background:color-mix(in_srgb,currentColor_5%,transparent)]
    text-muted-foreground`,
  timelineTransfer: 'text-[length:var(--dsh-content-font-size,var(--text-sm))] wrap-anywhere',
  timelineTransferOptions: 'grid gap-3 [&_label]:flex [&_label]:items-center [&_label]:gap-2',
  timelineDelete: `text-destructive! [.ling-timeline-dsh-timeline_&]:text-destructive
    [@container(max-width:22em)]:[.ling-timeline-timeline-level-row>&]:[grid-column:3]
    [@container(max-width:22em)]:[.ling-timeline-timeline-level-row>&]:[grid-row:1]
    [@media(hover:hover)]:[.ling-timeline-dsh-timeline_&:hover]:text-destructive
    [@media(hover:hover)]:[.ling-timeline-dsh-timeline_&:hover]:[background:color-mix(in_srgb,currentColor_8%,transparent)]`,
  timelinePanelHeader: `flex items-center justify-between gap-3 pb-4 [&_strong]:block [&_small]:block [&_small]:mt-0.5
    [&_small]:text-xs [&_small]:text-muted-foreground
    [.ling-timeline-dsh-timeline[data-detail]>&]:flex-none`,
  timelineHeading: `flex items-center justify-between gap-3 mx-0 mt-5 mb-3 [.ling-timeline-timeline-task-tree>&]:mt-0
    [.ling-timeline-timeline-details_&]:mx-0 [.ling-timeline-timeline-details_&]:mt-1
    [.ling-timeline-timeline-details_&]:mb-2 [.ling-timeline-timeline-prompt-editor_&]:mt-0
    [.ling-timeline-timeline-prompt-editor_&]:items-start [.ling-timeline-timeline-task-prompt_&]:m-0
    [.ling-timeline-timeline-task-prompt_&]:items-center`,
  timelineTabCount: `text-xs leading-[1] px-[5px] py-[3px] [background:var(--background)] text-muted-foreground
    rounded-sm tabular-nums`,
  timelineOverview: `[border:1px_solid_var(--border)] rounded-md px-4 py-3.5
    [background:color-mix(in_srgb,var(--timeline-status)_3%,var(--background))]`,
  timelineOverviewTitle: `flex justify-between items-start gap-3 mb-4 [&>strong]:[font-size:.95em] [&>strong]:font-medium
    [&>strong]:leading-[1.4]`,
  timelineOverall: `ling-timeline-timeline-overall flex items-center gap-3.5 [&_strong]:text-3xl [&_strong]:font-medium
    [&_strong]:tabular-nums [&_strong]:leading-[1.2] [&_strong]:[letter-spacing:-.03em] [&_strong>span]:text-base
    [&_strong>span]:ms-px [&_strong>span]:text-muted-foreground`,
  timelineProgress: `ling-timeline-timeline-progress h-1.5 min-w-0 flex-1 [background:var(--background)]
    [border:1px_solid_var(--border)] rounded-md overflow-hidden [&>span]:relative [&>span]:block
    [&>span]:h-full [&>span]:[background:var(--timeline-status)] [&>span]:[border-radius:inherit]
    [&>span]:[transition:width_320ms_cubic-bezier(.2,.8,.2,1),background-color_180ms_ease]
    data-[segmented]:relative data-[segmented]:flex data-[segmented]:isolate
    [&[data-segmented]>[data-part]]:flex-none [&[data-segmented]>[data-part]]:min-w-0
    [&[data-segmented]>[data-part]]:rounded-none [&[data-segmented]>[data-part]]:overflow-hidden
    [&[data-segmented]>[data-part]]:[transition:width_320ms_cubic-bezier(.2,.8,.2,1),filter_120ms_ease,box-shadow_120ms_ease]
    [&[data-segmented]>[data-part=done]]:[background:var(--color-green-500)]
    [&[data-segmented]>[data-part=active]]:[background:var(--primary,var(--primary))]
    [&[data-segmented]>[data-part=pending]]:bg-background
    [&[data-segmented]>[data-part=blocked]]:[background:repeating-linear-gradient(135deg,color-mix(in_srgb,var(--muted-foreground)_22%,var(--background))_0_3px,var(--background)_3px_6px)]
    [&[data-segmented]>[data-part=done]]:[border-start-start-radius:inherit]
    [&[data-segmented]>[data-part=done]]:[border-end-start-radius:inherit]
    [&[data-segmented]>:is([data-part=blocked],[data-part=active],[data-tip=true])]:[border-start-end-radius:inherit]
    [&[data-segmented]>:is([data-part=blocked],[data-part=active],[data-tip=true])]:[border-end-end-radius:inherit]
    [&[data-segmented]:focus-visible]:[outline:2px_solid_var(--primary)]
    [&[data-segmented]:focus-visible]:outline-offset-3 [.ling-timeline-timeline-overall_&]:h-2
    [.ling-timeline-timeline-task_&]:flex-none [.ling-timeline-timeline-task_&]:w-10
    [.ling-timeline-timeline-task_&]:h-1 [.ling-timeline-timeline-dock_&]:flex-1
    [.ling-timeline-timeline-dock_&]:min-w-6 [.ling-timeline-timeline-dock_&]:h-2
    [@media(hover:hover)]:[&[data-segmented]>[data-part]:hover]:relative
    [@media(hover:hover)]:[&[data-segmented]>[data-part]:hover]:z-1
    [@media(hover:hover)]:[&[data-segmented]>[data-part]:hover]:[filter:brightness(1.1)]
    [@media(hover:hover)]:[&[data-segmented]>[data-part]:hover]:[box-shadow:inset_0_0_0_1px_var(--foreground)]`,
  timelineProgressHighlight: `[.ling-timeline-timeline-progress[data-segmented]>&]:absolute
    [.ling-timeline-timeline-progress[data-segmented]>&]:[inset-block:0]
    [.ling-timeline-timeline-progress[data-segmented]>&]:[inset-inline-start:0]
    [.ling-timeline-timeline-progress[data-segmented]>&]:bg-transparent
    [.ling-timeline-timeline-progress[data-segmented]>&]:[border-radius:inherit]
    [.ling-timeline-timeline-progress[data-segmented]>&]:overflow-hidden
    [.ling-timeline-timeline-progress[data-segmented]>&]:pointer-events-none`,
  timelineTaskStats: `flex items-center justify-between flex-wrap [gap:4px_12px] mt-3 text-xs text-muted-foreground
    tabular-nums`,
  timelineEta: 'inline-flex items-center gap-1 whitespace-nowrap',
  timelineTaskControls: `ling-timeline-timeline-task-controls grid gap-2 text-xs [&>small]:[font-size:inherit]
    [&>small]:leading-[1.5] [&>small]:wrap-anywhere`,
  timelineTaskGrid: `[.ling-timeline-timeline-task-controls>&]:grid
    [.ling-timeline-timeline-task-controls>&]:[grid-template-columns:minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]
    [.ling-timeline-timeline-task-controls>&]:gap-2`,
  timelinePlaybackAnchor: `flex items-stretch min-w-0 focus-visible:[outline:2px_solid_var(--primary)]
    focus-visible:outline-offset-3 focus-visible:rounded-md`,
  timelinePriorityMenu: 'ling-timeline-timeline-priority-menu block! min-w-0',
  timelineTaskAction: `[.ling-timeline-dsh-timeline_.ling-timeline-timeline-priority-menu_&]:h-full
    [.ling-timeline-dsh-timeline_&]:flex [.ling-timeline-dsh-timeline_&]:items-center
    [.ling-timeline-dsh-timeline_&]:justify-center [.ling-timeline-dsh-timeline_&]:gap-1.5
    [.ling-timeline-dsh-timeline_&]:w-full [.ling-timeline-dsh-timeline_&]:h-auto
    [.ling-timeline-dsh-timeline_&]:min-h-10 [.ling-timeline-dsh-timeline_&]:p-2
    [.ling-timeline-dsh-timeline_&]:[font-size:inherit] [.ling-timeline-dsh-timeline_&]:text-center
    [&>svg]:flex-none [&>span]:min-w-0 [&>span]:max-w-full
    [.ling-timeline-dsh-timeline_&[aria-pressed=true]]:text-primary
    [.ling-timeline-dsh-timeline_&[aria-pressed=true]]:[border-color:currentColor]
    [.ling-timeline-dsh-timeline_&[aria-pressed=true]]:[background:color-mix(in_srgb,currentColor_8%,var(--background))]
    [&[data-action=pause]_svg]:text-amber-500
    [&:is([data-action=resume],[data-action=done])_svg]:text-green-500`,
  timelinePlaybackPending: 'font-medium [letter-spacing:.08em] leading-[1] text-muted-foreground',
  timelinePlaybackRetry: `absolute top-[3px] [inset-inline-end:3px] w-[5px] h-[5px] rounded-full 
    [background:var(--color-amber-500)]`,
  timelinePriorityTrigger: `ling-timeline-timeline-priority-trigger [.ling-timeline-dsh-timeline_&]:gap-1
    [.ling-timeline-dsh-timeline_&]:px-1.5 [&>svg]:text-muted-foreground`,
  timelinePriorityTitle: 'overflow-hidden text-ellipsis whitespace-nowrap',
  timelinePriorityBadge: `[.ling-timeline-timeline-priority-trigger>&]:[font-size:inherit]
    [&[data-priority=P0]]:[--timeline-priority:var(--destructive)]
    [&[data-priority=P1]]:[--timeline-priority:var(--color-amber-500)]
    [&[data-priority=P2]]:[--timeline-priority:var(--primary)]
    [&[data-priority=P3]]:[--timeline-priority:var(--muted-foreground)] inline-block flex-none px-[5px]
    py-px leading-[1.3] rounded-sm text-xs font-medium
    text-[color:var(--timeline-priority,var(--muted-foreground))]
    [background:color-mix(in_srgb,currentColor_8%,transparent)]`,
  timelinePriorityOption: 'flex items-center gap-2',
  timelinePlanControls: '[&>small]:block [&>small]:mt-2 [&>small]:[font-size:.82em] [&>small]:leading-[1.5] [&>small]:wrap-anywhere',
  timelinePlayback: `[.ling-timeline-dsh-timeline_&]:relative [.ling-timeline-dsh-timeline_&]:inline-flex
    [.ling-timeline-dsh-timeline_&]:items-center [.ling-timeline-dsh-timeline_&]:justify-center
    [.ling-timeline-dsh-timeline_&]:flex-none [.ling-timeline-dsh-timeline_&]:w-7.5
    [.ling-timeline-dsh-timeline_&]:h-7.5 [.ling-timeline-dsh-timeline_&]:p-0
    [.ling-timeline-dsh-timeline_&]:whitespace-nowrap [.ling-timeline-dsh-timeline_&]:text-sm
    [.ling-timeline-dsh-timeline_&]:leading-[1]
    [.ling-timeline-dsh-timeline_&]:[border:1px_solid_color-mix(in_srgb,currentColor_25%,transparent)]
    [.ling-timeline-dsh-timeline_&]:rounded-md
    [.ling-timeline-dsh-timeline_&]:text-green-500
    [.ling-timeline-dsh-timeline_&]:[background:color-mix(in_srgb,currentColor_8%,transparent)]
    [.ling-timeline-dsh-timeline_&[data-action=pause]]:text-amber-500
    [@media(hover:hover)]:[.ling-timeline-dsh-timeline_&:hover]:[background:color-mix(in_srgb,currentColor_15%,transparent)]`,
  timelineTreeNavigation: `grid [grid-template-columns:30px_minmax(0,1fr)_30px] items-center gap-2 relative px-8.5 mx-0 mt-0 mb-4 min-h-11
    data-[single]:[grid-template-columns:minmax(0,1fr)]`,
  timelineTreeLabel: `min-w-0 text-center [&>small]:block [&>small]:text-xs [&>small]:text-muted-foreground
    [&>small]:tabular-nums`,
  timelineTreePicker: `flex items-center justify-center min-w-0 [&_select]:appearance-none [&_select]:max-w-full [&_select]:min-w-0
    [&_select]:text-ellipsis [&_select]:text-center [&_select]:[text-align-last:center] [&_select]:font-medium
    [&_select]:border-0 [&_select]:[background:none] [&_select]:px-2 [&_select]:py-1 [&_select]:cursor-pointer
    [&_select:focus-visible]:bg-accent [@media(hover:hover)]:[&_select:hover]:bg-accent`,
  timelineTreeActions: 'absolute [inset-inline-end:0] top-[7px]',
  timelineIconButton: `[.ling-timeline-dsh-timeline_&]:inline-flex [.ling-timeline-dsh-timeline_&]:items-center
    [.ling-timeline-dsh-timeline_&]:justify-center [.ling-timeline-dsh-timeline_&]:flex-none
    [.ling-timeline-dsh-timeline_&]:w-7.5 [.ling-timeline-dsh-timeline_&]:h-7.5
    [.ling-timeline-dsh-timeline_&]:p-[5px] [.ling-timeline-timeline-detail-header>&]:[margin-inline-start:-6px]`,
  timelineEstimateHelp: `[.ling-timeline-dsh-timeline_&]:w-6 [.ling-timeline-dsh-timeline_&]:h-6 [.ling-timeline-dsh-timeline_&]:p-1
    [.ling-timeline-timeline-task-metrics_dt>&]:[margin-block:-4px]`,
  timelineTasks: `[list-style:none] p-0 m-0 [&_ul]:[list-style:none] [&_ul]:p-0 [&_ul]:m-0 pb-1 [&_ul]:ms-[11px] [&_ul]:ps-3
    [&_ul]:[border-inline-start:1.5px_solid_var(--timeline-line)] [&_ul>li]:relative [&_ul>li:before]:content-['']
    [&_ul>li:before]:absolute [&_ul>li:before]:[inset-inline-start:-12px] [&_ul>li:before]:top-6.5
    [&_ul>li:before]:w-3 [&_ul>li:before]:[border-block-start:1.5px_solid_var(--timeline-line)]
    [&_ul>li:before]:pointer-events-none`,
  timelineTask: `ling-timeline-timeline-task flex items-center gap-1.5 min-h-13 rounded-md p-1
    [&[data-selected=true]]:[background:var(--background)] hover:[background:var(--background)]`,
  timelineDisclosure: 'w-5 h-7 flex-none flex items-center justify-center p-0',
  timelineLeaf: `ling-timeline-timeline-leaf w-5 h-7 flex-none flex items-center justify-center border-0 [background:none] p-0
    text-muted-foreground text-[color:var(--timeline-status)]`,
  timelineCaret: 'flex [transition:transform_.16s_ease] [&[data-expanded=true]]:[transform:rotate(90deg)]',
  timelineStatusDot: `w-1.5 h-1.5 [border:1px_solid_currentColor] rounded-full 
    [.ling-timeline-timeline-leaf[data-status=active]_&]:bg-current`,
  timelineTaskTitle: `min-w-0 flex-1 text-start px-0 py-1 [&>span]:block [&>span]:overflow-hidden [&>span]:text-ellipsis
    [&>span]:whitespace-nowrap [&>small]:flex [&>small]:items-center [&>small]:gap-1.5
    [&>small]:text-muted-foreground [&>small]:text-xs [&>small]:mt-1 [&_small>[data-tone]]:flex-none
    [&_small>[data-tone]]:text-xs [&_small>[data-tone]]:px-1.5 [&_small>[data-tone]]:py-0
    [&_small>[data-tone]]:leading-4`,
  timelineTaskNote: 'overflow-hidden text-ellipsis whitespace-nowrap',
  timelinePercent: 'text-xs tabular-nums min-w-[8ch] flex-none text-end text-muted-foreground',
  timelineDockBar: `ling-timeline-timeline-dock-bar flex items-center gap-2.5
    [max-width:calc(var(--dsh-composer-card-max-width)_-_4_*_var(--dsh-composer-dock-inset))] h-9 mx-auto my-0 pl-3
    pr-[5px] py-1 relative isolate 
    rounded-md shadow-md [&:before]:content-[''] [&:before]:absolute
    [&:before]:[z-index:-1] [&:before]:inset-0 [&:before]:[border-radius:inherit]
    [&:before]:[background:var(--popover)] [&:before]:[backdrop-filter:none]
    [&:before]:pointer-events-none cursor-pointer select-none`,
  timelineAnnotationEditor: `
    relative isolate
     rounded-md
    shadow-md [&:before]:content-[''] [&:before]:absolute [&:before]:[z-index:-1]
    [&:before]:inset-0 [&:before]:[border-radius:inherit] [&:before]:[background:var(--popover)]
    [&:before]:[backdrop-filter:none] [&:before]:pointer-events-none grid gap-2 mb-2.5
    p-3 animate-in [&>label]:text-xs [&>label]:text-muted-foreground
    [&_textarea]:w-full [&_textarea]:min-h-16 [&_textarea]:[max-height:min(24vh,180px)] [&_textarea]:resize-y
    [&_textarea]:border-0 [&_textarea]:rounded-md [&_textarea]:bg-transparent
    [&_textarea]:px-0 [&_textarea]:py-1.5 [&_textarea]:leading-[1.5]
    [.ling-timeline-dsh-timeline_&_textarea:focus-visible]:outline-none
    focus-within:[outline:2px_solid_var(--primary)] focus-within:outline-offset-1 [&>div]:flex
    [&>div]:justify-end [&>div]:gap-2`,
  timelineDockHighlight: `absolute [z-index:-1] inset-0 [border-radius:inherit] bg-accent opacity-0 [transition:opacity_120ms_ease]
    pointer-events-none [.ling-timeline-timeline-dock-bar:active>&]:opacity-100
    [.ling-timeline-timeline-dock-bar:active>&]:[background:var(--secondary)]
    [.ling-timeline-timeline-dock-bar>.ling-timeline-timeline-dock-remove:active~&]:opacity-0
    [@media(hover:hover)]:[.ling-timeline-timeline-dock-bar:hover>&]:opacity-100
    [@media(hover:hover)]:[.ling-timeline-timeline-dock-bar>.ling-timeline-timeline-dock-remove:hover~&]:opacity-0`,
  timelineDockToggle: `[.ling-timeline-timeline-dock_&:active:not(:disabled)]:bg-transparent
    [@media(hover:hover)]:[.ling-timeline-timeline-dock_&:hover:not(:disabled)]:bg-transparent`,
  timelineDockTitle: '[flex:0_1_auto] min-w-0 [max-width:min(30%,18ch)] overflow-hidden text-ellipsis whitespace-nowrap font-medium',
  timelineDockPercent: 'flex-none tabular-nums text-muted-foreground',
  timelineDockLabel: 'absolute w-px h-px [margin:-1px] overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  timelineDockClose: `hidden
    [body:has(.ling-timeline-dsh-timeline[data-timeline-dock-open=true])_.ling-timeline-timeline-dock[data-current-tree=true]_&]:block`,
  timelineDockOpen: '[body:has(.ling-timeline-dsh-timeline[data-timeline-dock-open=true])_.ling-timeline-timeline-dock[data-current-tree=true]_&]:hidden',
  timelineScrollHint: 'mx-0! mt-0! mb-3.5! leading-[1.5]',
  timelineColumnHeaders: `ling-timeline-timeline-column-headers grid [transition:grid-template-columns_210ms_cubic-bezier(.2,.8,.2,1)]
    overflow-hidden [scrollbar-gutter:stable] [border:1.25px_solid_var(--timeline-border)] [border-bottom:0]
    [border-radius:var(--radius-md)_var(--radius-md)_0_0] bg-background [&_button]:flex
    [&_button]:items-center [&_button]:justify-center [&_button]:gap-[5px] [&_button]:min-w-0 [&_button]:min-h-9.5
    [&_button]:px-0.5 [&_button]:py-1.5 [&_button]:border-0
    [&_button]:[border-inline-start:1px_solid_var(--border)] [&_button]:[background:none]
    [&_button]:text-muted-foreground [&_button]:text-xs [&_button]:whitespace-nowrap
    [&_button_strong]:font-medium [&_button_strong]:overflow-hidden [&_button_strong]:text-clip
    [&_button[aria-pressed=true]]:text-foreground
    [&_button[aria-pressed=true]]:[box-shadow:inset_0_-2px_var(--timeline-level)]
    [&_button[aria-pressed=true]]:[background:color-mix(in_srgb,var(--timeline-level)_5%,var(--background))]`,
  timelineColumns: 'grid [transition:grid-template-columns_210ms_cubic-bezier(.2,.8,.2,1)] absolute inset-0 z-2 pointer-events-none',
  timelineLevelDot: `[.ling-timeline-timeline-column-headers_button[data-history=true]_&]:bg-transparent
    [.ling-timeline-timeline-column-headers_button[data-history=true]_&]:[box-shadow:inset_0_0_0_1px_var(--timeline-level)]
    inline-block w-1.5 h-1.5 flex-none rounded-full [background:var(--timeline-level)]`,
  timelineRulerHeading: 'self-center text-xs text-center text-muted-foreground',
  timelineTableScroll: 'overflow-x-auto',
  timelineFontMetric: 'absolute w-[1em] h-[1em] invisible pointer-events-none',
  timelineCanvas: 'relative min-w-0',
  timelineNow: `absolute [inset-inline-start:0] top-0 z-3 w-[51px] [border-top:1px_solid_var(--primary)] px-0.5 py-[3px]
    bg-background text-xs leading-3 text-primary pointer-events-none`,
  timelineTick: `absolute [inset-inline:0] [border-top:1px_solid_var(--border)] pointer-events-none
    [&_time]:absolute [&_time]:[inset-inline-start:3px] [&_time]:[top:-7px] [&_time]:w-[45px]
    [&_time]:leading-3 [&_time]:text-xs [&_time]:tabular-nums [&_time]:text-muted-foreground
    [&_time]:bg-background`,
  timelineTickMajor: `[border-top-color:color-mix(in_srgb,var(--muted-foreground)_35%,var(--border))]
    [&_time]:font-medium [&_time]:text-foreground`,
  timelineTickMinor: `[border-top-color:color-mix(in_srgb,var(--border)_55%,transparent)]
    [&_time]:text-[color:var(--muted-foreground,var(--muted-foreground))]`,
  timelineColumn: `relative min-w-0 [border-inline-start:1px_solid_var(--border)] [container-type:inline-size]
    [&[data-focused=true]]:[background:color-mix(in_srgb,var(--timeline-level)_2%,transparent)]`,
  timelineBlock: `ling-timeline-timeline-block absolute block [inset-inline:3px] min-w-0 overflow-hidden
    [border-inline-start:3px_solid_var(--timeline-level)] text-start p-0 pointer-events-auto
    [&[data-needs-focus=true]]:cursor-zoom-in [&[data-density=bar]]:[border-block:0]
    [&[data-density=bar]]:rounded-xs focus-visible:z-4
    [&:not([data-density=bar]):focus-visible]:[outline-offset:-2px]!
    [&[data-source=no-activity]]:[border-inline-start-color:var(--border)]
    [&[data-source=no-activity]]:text-muted-foreground
    [&[data-source=no-activity]]:[background:var(--background)]`,
  timelineBlockContent: `absolute [inset-inline:0] flex flex-col items-stretch gap-1 px-2 py-1.5 leading-[1.5] overflow-hidden
    max-h-full [.ling-timeline-timeline-block[data-density=compact]_&]:px-1.5
    [.ling-timeline-timeline-block[data-density=compact]_&]:py-0.5
    [.ling-timeline-timeline-block[data-density=bar]_&]:h-full
    [.ling-timeline-timeline-block[data-density=bar]_&]:p-0
    [.ling-timeline-timeline-block[data-density=bar]_&]:justify-center
    [@container(max-width:96px)]:[.ling-timeline-timeline-block[data-density=full]_&]:px-[5px]
    [@container(max-width:96px)]:[.ling-timeline-timeline-block[data-density=full]_&]:py-1
    [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:p-0.5`,
  timelineBlockOpen: `hidden [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:block
    [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:text-center
    [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:whitespace-nowrap
    [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:[font-size:0]
    [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:leading-[1.5]
    [@container(max-width:56px)]:[&:after]:[content:'↗'] [@container(max-width:56px)]:[&:after]:text-sm`,
  timelineBlockMark: `hidden [.ling-timeline-timeline-block[data-density=bar]_&]:block
    [.ling-timeline-timeline-block[data-density=bar]_&]:text-center
    [.ling-timeline-timeline-block[data-density=bar]_&]:leading-[0]
    [.ling-timeline-timeline-block[data-density=bar]_&]:text-sm`,
  timelineBlockCopy: `[.ling-timeline-timeline-block[data-density=compact]_&]:block
    [.ling-timeline-timeline-block[data-density=compact]_&]:whitespace-nowrap
    [.ling-timeline-timeline-block[data-density=compact]_&]:text-ellipsis
    [@container(max-width:56px)]:[.ling-timeline-timeline-block:not([data-density=bar])_&]:hidden
    [display:-webkit-box] [-webkit-box-orient:vertical] overflow-hidden leading-[1.5]`,
  timelineBlockTime: `[@container(max-width:96px)]:[.ling-timeline-timeline-block_&]:hidden
    [@container(max-width:56px)]:[.ling-timeline-timeline-block_&]:hidden block flex-none text-xs
    leading-[1.4] whitespace-nowrap text-muted-foreground tabular-nums`,
  timelineDetailHeader: `ling-timeline-timeline-detail-header flex items-center gap-2 mx-0 mt-0 mb-3 [&>h2]:flex-1 [&>h2]:min-w-0
    [&>h2]:[font-size:1.05em] [.ling-timeline-timeline-detail-layout>&]:flex-none`,
  timelineDetails: `ling-timeline-timeline-details [.ling-timeline-timeline-detail-page>&]:m-0
    [.ling-timeline-timeline-detail-page>&]:p-0 [.ling-timeline-timeline-detail-page>&]:border-0 mt-3 pt-2
    [border-top:1px_solid_var(--border)] [&_ul]:ps-5 [&_ul]:mx-0 [&_ul]:my-1 [&_li]:mx-0
    [&_li]:my-1.5`,
  timelineDetailLayout: 'ling-timeline-timeline-detail-layout flex flex-col flex-1 min-h-0',
  timelineDetailScroll: 'flex-1 min-h-0 overflow-auto overscroll-contain px-0.5 pt-0 pb-3 [scroll-padding-block:12px]',
  timelineDetailActions: 'flex-none pt-3 [border-top:1px_solid_var(--border)] bg-background',
  timelineAnnotations: `mt-5 pt-4 [border-top:1px_solid_var(--border)]
    [.ling-timeline-timeline-discussion-history_&]:mt-3 [.ling-timeline-timeline-discussion-history_&]:pt-0
    [.ling-timeline-timeline-discussion-history_&]:border-0
    [.ling-timeline-timeline-discussion-history_&>h3]:hidden [&>h3]:mb-3 [&>h3]:font-medium`,
  timelineDiscussionHistory: `ling-timeline-timeline-discussion-history mt-5 [border-top:1px_solid_var(--timeline-border)] pt-2.5 mt-7
    [border-top-width:2px] [&>[data-slot=collapsible-trigger]]:w-fit [&>[data-slot=collapsible-trigger]]:min-h-7.5 [&>[data-slot=collapsible-trigger]]:px-1.5 [&>[data-slot=collapsible-trigger]]:py-1
    [&>[data-slot=collapsible-trigger]]:cursor-pointer [&>[data-slot=collapsible-trigger]]:text-muted-foreground [&>[data-slot=collapsible-trigger]]:rounded-md
    [&>[data-slot=collapsible-trigger]]:[transition:background-color_140ms_ease,color_140ms_ease]
    [@media(hover:hover)]:[&>[data-slot=collapsible-trigger]:hover]:text-foreground [@media(hover:hover)]:[&>[data-slot=collapsible-trigger]:hover]:bg-accent`,
  timelineTaskHistory: `ling-timeline-timeline-task-history mt-5 [border-top:1px_solid_var(--timeline-border)] pt-2.5 [&>[data-slot=collapsible-trigger]]:w-fit
    [&>[data-slot=collapsible-trigger]]:min-h-7.5 [&>[data-slot=collapsible-trigger]]:px-1.5 [&>[data-slot=collapsible-trigger]]:py-1 [&>[data-slot=collapsible-trigger]]:cursor-pointer
    [&>[data-slot=collapsible-trigger]]:text-muted-foreground [&>[data-slot=collapsible-trigger]]:rounded-md
    [&>[data-slot=collapsible-trigger]]:[transition:background-color_140ms_ease,color_140ms_ease]
    [@media(hover:hover)]:[&>[data-slot=collapsible-trigger]:hover]:text-foreground [@media(hover:hover)]:[&>[data-slot=collapsible-trigger]:hover]:bg-accent`,
  timelineReportChildren: `[&>[data-slot=collapsible-trigger]]:w-fit [&>[data-slot=collapsible-trigger]]:min-h-7.5 [&>[data-slot=collapsible-trigger]]:px-1.5 [&>[data-slot=collapsible-trigger]]:py-1 [&>[data-slot=collapsible-trigger]]:cursor-pointer
    [&>[data-slot=collapsible-trigger]]:text-muted-foreground [&>[data-slot=collapsible-trigger]]:rounded-md
    [&>[data-slot=collapsible-trigger]]:[transition:background-color_140ms_ease,color_140ms_ease] min-w-0 mt-4 pt-2.5
    [border-top:1px_solid_var(--border)] [@media(hover:hover)]:[&>[data-slot=collapsible-trigger]:hover]:text-foreground
    [@media(hover:hover)]:[&>[data-slot=collapsible-trigger]:hover]:bg-accent`,
  timelineAnnotationList: '[.ling-timeline-timeline-task-history>&]:mt-3! [list-style:none]! p-0! m-0! grid gap-3',
  timelineAnnotationTarget: 'text-xs font-medium leading-[1.5] mx-0! mt-0! mb-2!',
  timelineAnnotation: 'p-3 [border:1px_solid_var(--timeline-border)] rounded-md',
  timelineAnnotationHeading: `flex items-center flex-wrap [gap:6px_10px] text-xs [&_strong]:font-medium [&_time]:flex-1
    [&_time]:text-muted-foreground [&_time]:text-xs [&_[data-tone]]:text-xs
    [&_[data-tone]]:whitespace-nowrap`,
  timelineAnnotationReply: `mt-3 px-3 py-2.5 [border-inline-start:2px_solid_var(--color-green-500)]
    [background:color-mix(in_srgb,var(--color-green-500)_4%,transparent)]
    rounded-md`,
  timelineAnnotationCount: 'me-auto self-center text-xs text-muted-foreground tabular-nums',
  timelineReportNote: 'text-xs!',
  timelineReportList: 'grid gap-2 mt-2',
  timelineReportLink: `flex items-center gap-2 w-full min-w-0 text-start [border-inline-start:3px_solid_var(--timeline-level)]
    px-2.5 py-2 min-h-9.5 [&_time]:flex-none [&_time]:text-xs [&_time]:tabular-nums
    [&_time]:text-muted-foreground [&>svg]:flex-none [&>svg]:text-muted-foreground`,
  timelineReportLinkCopy: 'flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  timelineEmpty: `px-4 py-6 text-center [border:1.5px_dashed_var(--timeline-border)] rounded-md
    text-muted-foreground`,
  timelineSummary: `p-4 [border:1px_solid_var(--border)] rounded-md
    [&:has(.ling-timeline-timeline-detail-header)]:[border-top:3px_solid_var(--timeline-level)]
    [&_[data-section=uncertainties]_h4]:[border-inline-start:3px_solid_var(--color-amber-500)]
    [&_[data-section=uncertainties]_h4]:ps-2
    [&_[data-section=userActions]_h4]:[border-inline-start:3px_solid_var(--primary)]
    [&_[data-section=userActions]_h4]:ps-2`,
  timelineReportMeta: 'flex flex-wrap [gap:6px_16px] text-muted-foreground text-xs',
  timelineMarkdown: 'min-w-0 my-2',
  timelineSettings: `[container-type:inline-size] h-auto overflow-visible px-0 pt-0 pb-6 [&_h2]:text-base [&_h2]:font-medium
    [&_h2]:m-0 [&_h3]:text-sm [&_h3]:font-medium [&_h3]:mx-0 [&_h3]:mt-0 [&_h3]:mb-3
    [&_:is(input[type=number],select)]:[height:max(34px,calc(1.5em_+_14px))]
    [&_:is(input[type=number],select)]:leading-[1.5] [&_:is(input[type=number],select)]:py-1.5`,
  timelinePageHeader: '[margin-block:0_16px]',
  timelinePageTitle: 'flex items-center gap-3 flex-wrap min-w-0',
  timelineSettingsSection: 'py-5 [border-top:1px_solid_var(--border)] [&>h2]:[margin-block-end:16px]',
  timelineSaveActions: 'flex items-center justify-end gap-2.5 flex-wrap ms-auto [&>span]:max-w-[260px]',
  timelinePrimary: `[.ling-timeline-dsh-timeline_&]:text-background [.ling-timeline-dsh-timeline_&]:px-3.5
    [.ling-timeline-dsh-timeline_&]:py-2 [.ling-timeline-dsh-timeline_&]:whitespace-nowrap`,
  timelineConfigControls: 'flex items-start [gap:24px_40px] flex-wrap',
  timelineSetting: 'grid gap-1.5 text-xs min-w-0',
  timelineSwitchControl: 'ling-timeline-timeline-switch-control grid gap-1.5 text-xs min-w-0',
  timelineSettingLabel: 'flex items-center gap-1.5',
  timelineOptionHelp: 'inline-grid place-items-center flex-none w-6 h-6 p-0',
  timelineSwitchRow: 'flex items-center [min-height:max(34px,calc(1.5em_+_14px))]',
  timelineConfigLayout: `[.ling-timeline-timeline-switch-control+&]:[margin-block-start:20px] grid
    [grid-template-columns:minmax(300px,360px)_minmax(0,1fr)] gap-7
    [@container(max-width:720px)]:[grid-template-columns:1fr] [@container(max-width:720px)]:gap-6`,
  timelineReminderInput: 'flex items-center gap-2 whitespace-nowrap',
  timelineTaskMetrics: `ling-timeline-timeline-task-metrics grid [grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr))]
    gap-2 w-full mx-0 my-4 [&_div]:grid [&_div]:[align-content:start] [&_div]:gap-1.5 [&_div]:p-3
    [&_div]:[border:1px_solid_var(--border)] [&_div]:rounded-md
    [&_div]:[background:var(--background)] [&_dt]:flex [&_dt]:items-center [&_dt]:gap-0.5
    [&_dt]:text-muted-foreground [&_dt]:text-xs [&_dd]:m-0 [&_dd]:[font-size:1.1em] [&_dd]:font-medium
    [&_dd]:leading-[1.35] [&_dd]:tabular-nums`,
  timelineLevels: '[&>p]:mb-5',
  timelineLevelList: `grid gap-1 [container-type:inline-size]
    [@container(max-width:720px)]:[grid-template-columns:repeat(auto-fit,minmax(min(100%,22em),1fr))]`,
  timelineLevelRow: `ling-timeline-timeline-level-row grid [grid-template-columns:minmax(72px,1fr)_auto_30px] items-center gap-2
    relative min-h-18 [border:1.25px_solid_var(--timeline-border)] rounded-md p-3
    [&:has(.ling-timeline-timeline-level-choice[aria-pressed=true])]:[background:var(--background)]
    [&:has(.ling-timeline-timeline-level-choice[aria-pressed=true])]:[border-color:var(--timeline-level)]`,
  timelineLevelChoice: `ling-timeline-timeline-level-choice flex items-center gap-2 w-full min-w-0 text-start p-0 [&_strong]:block
    [&_small]:block [&_small]:text-xs [&_small]:text-muted-foreground [&_small]:mt-0.5
    [@container(max-width:22em)]:[grid-column:1/3]`,
  timelineGlobalChoice: `block w-full min-h-18 px-4 py-3 mx-0 mt-0 mb-3.5 text-start
    [&[aria-pressed=true]]:[background:var(--background)]
    [&[aria-pressed=true]]:[border-color:var(--primary)] [&_strong]:block [&_small]:block
    [&_small]:text-xs [&_small]:text-muted-foreground [&_small]:mt-[3px]`,
  timelinePeriodInput: `flex items-center gap-1 whitespace-nowrap [&_input[type=number]]:w-[4.3em] [&_input[type=number]]:min-w-0
    [&_input[type=number]]:px-1 [&_input[type=number]]:py-1.5 [&_select]:w-[5.1em] [&_select]:px-1
    [&_select]:py-1.5 [&_select]:whitespace-nowrap [&_select]:flex-none
    [@container(max-width:22em)]:[grid-column:1/-1] [@container(max-width:22em)]:[grid-row:2]`,
  timelineAddLevel: `flex items-center justify-center w-full min-h-13 hover:[border-color:var(--primary)]
    hover:text-primary`,
  timelineLevelMarker: `flex items-center justify-center w-7 h-7 flex-none
    [border:1px_solid_color-mix(in_srgb,var(--timeline-level)_55%,var(--border))]
    [background:color-mix(in_srgb,var(--timeline-level)_10%,transparent)] rounded-full 
    text-xs text-foreground`,
  timelinePromptEditor: `ling-timeline-timeline-prompt-editor min-w-0 [&_textarea]:block [&_textarea]:w-full [&_textarea]:resize-y
    [&_textarea]:leading-[1.65] [&_textarea]:[border:1px_solid_var(--border)]
    [&_textarea]:rounded-md [&_textarea]:bg-background [&_textarea]:p-4
    [&_textarea]:min-h-[340px] [&_textarea]:mt-4 [&_textarea::placeholder]:text-muted-foreground
    [&_textarea::placeholder]:opacity-70 [@container(max-width:720px)]:[&_textarea]:min-h-[260px]`,
  timelineTaskPrompt: `ling-timeline-timeline-task-prompt [&_textarea]:block [&_textarea]:w-full [&_textarea]:resize-y
    [&_textarea]:leading-[1.65] [&_textarea]:[border:1px_solid_var(--border)]
    [&_textarea]:rounded-md [&_textarea]:bg-background [&_textarea]:p-4 grid gap-2
    [&_h2]:m-0 [&>p]:m-0`,
  timelinePromptFoot: 'mt-2.5 text-end tabular-nums',
  timelineDockRemove: 'ling-timeline-timeline-dock-remove',
}

export default styles
