/** Tailwind utilities for PluginManagerPage. */
const styles = {
  page: `ling-plugin-manager-page-page [--plugin-page-inset:clamp(24px,4vw,48px)] [--plugin-page-top-inset:28px]
    [--bundle-progress-size:14px] [--bundle-toggle-gap:8px] [--card-head-inset:8px] [--card-icon-size:48px]
    [--card-head-gap:14px] flex flex-col items-center box-border h-full [padding:0_var(--plugin-page-inset)]
    text-foreground [@media(max-width:767px)]:[--plugin-page-inset:20px] [&>*]:flex-none [&>*]:w-full
    [&>*]:max-w-[960px]`,
  pageBar: `ling-plugin-manager-page-page-bar
    [.ling-plugin-manager-page-page-body>&]:[container:plugin-page-bar_/_inline-size]
    [.ling-plugin-manager-page-page-body>&]:self-start [.ling-plugin-manager-page-page-body>&]:relative
    [.ling-plugin-manager-page-page-body>&]:flex [.ling-plugin-manager-page-page-body>&]:flex-col
    [.ling-plugin-manager-page-page-body>&]:[width:calc(100%_+_2_*_var(--plugin-page-inset)_+_var(--plugin-page-scrollbar-width,0px))]
    [.ling-plugin-manager-page-page-body>&]:[max-width:none]
    [.ling-plugin-manager-page-page-body>&]:[margin-inline:calc(-1_*_var(--plugin-page-inset))]
    [.ling-plugin-manager-page-page-body>&]:box-border
    [.ling-plugin-manager-page-page-body>&]:[padding-inline:var(--plugin-page-inset)]
    [.ling-plugin-manager-page-page-body>&[data-measuring]]:absolute
    [.ling-plugin-manager-page-page-body>&[data-measuring]]:top-0
    [.ling-plugin-manager-page-page-body>&[data-measuring]]:left-0
    [.ling-plugin-manager-page-page-body>&[data-measuring]]:m-0
    [.ling-plugin-manager-page-page-body>&[data-measuring]]:invisible
    [.ling-plugin-manager-page-page-body>&[data-measuring]]:pointer-events-none
    [.ling-plugin-manager-page-page-body>&[data-natural]]:sticky
    [.ling-plugin-manager-page-page-body>&[data-natural]]:top-0
    [.ling-plugin-manager-page-page-body>&[data-natural]]:[height:var(--plugin-header-rest-height)]
    [.ling-plugin-manager-page-page-body>&[data-natural]]:z-2
    [.ling-plugin-manager-page-page-body>&[data-natural]]:pointer-events-none
    [&[data-natural]_[data-plugin-header-part]]:absolute
    [&[data-natural]_[data-plugin-header-part]]:[left:var(--plugin-part-x)]
    [&[data-natural]_[data-plugin-header-part]]:[top:var(--plugin-part-y)]
    [&[data-natural]_[data-plugin-header-part]]:[width:var(--plugin-part-width)]
    [&[data-natural]_[data-plugin-header-part]]:m-0 [&[data-natural]_[data-plugin-header-part]]:pointer-events-auto
    [&[data-natural]::before]:content-[''] [&[data-natural]::before]:absolute
    [&[data-natural]::before]:[inset:0_0_auto]
    [&[data-natural]::before]:[height:var(--plugin-header-paint-height,var(--plugin-header-rest-height))]
    [&[data-natural]::before]:bg-background [&[data-natural]::before]:pointer-events-none
    [&[data-natural][data-compact]::after]:content-[''] [&[data-natural][data-compact]::after]:absolute
    [&[data-natural][data-compact]::after]:[inset-inline:0] [&[data-natural][data-compact]::after]:top-0
    [&[data-natural][data-compact]::after]:[height:var(--plugin-header-compact-height)]
    [&[data-natural][data-compact]::after]:box-border
    [&[data-natural][data-compact]::after]:[border-bottom:1px_solid_var(--input)]
    [&[data-compact]:not([data-natural])]:[--plugin-page-top-inset:16px] [&[data-compact]:not([data-natural])]:pb-4
    [&[data-compact]:not([data-natural])::after]:content-[''] [&[data-compact]:not([data-natural])::after]:absolute
    [&[data-compact]:not([data-natural])::after]:[inset-inline:0]
    [&[data-compact]:not([data-natural])::after]:bottom-0
    [&[data-compact]:not([data-natural])::after]:[border-bottom:1px_solid_var(--input)]
    [&[data-compact]:not([data-natural])::after]:pointer-events-none`,
  pageHead: `ling-plugin-manager-page-page-head [.ling-plugin-manager-page-page-bar>&]:self-center
    [.ling-plugin-manager-page-page-bar>&]:w-full [.ling-plugin-manager-page-page-bar>&]:max-w-[960px]
    [.ling-plugin-manager-page-page-bar[data-natural]_&]:relative
    [.ling-plugin-manager-page-page-bar[data-natural]_&]:[height:var(--plugin-header-paint-height)]
    [.ling-plugin-manager-page-page-bar[data-natural]_&]:pt-0
    [.ling-plugin-manager-page-page-bar[data-natural]_&]:[clip-path:inset(0)]
    [.ling-plugin-manager-page-page-bar[data-natural]_&]:pointer-events-auto flex flex-wrap items-start
    justify-between gap-4 box-border [padding-top:var(--plugin-page-top-inset)]
    [[data-platform='darwin']_&]:[padding-top:calc(var(--plugin-page-top-inset)_+_var(--dsh-frame-top-clearance,0px))]
    [[data-platform='darwin']_.ling-plugin-manager-page-page-bar[data-compact]:not([data-natural])_&]:[padding-top:var(--plugin-page-top-inset)]
    [[data-platform='darwin']_[data-sidebar-collapsed]_.ling-plugin-manager-page-page-bar[data-compact]:not([data-natural])_&]:[--plugin-page-top-inset:8px]
    [[data-platform='darwin']_[data-sidebar-collapsed]_.ling-plugin-manager-page-page-bar[data-compact]:not([data-natural])_&]:[padding-top:calc(var(--plugin-page-top-inset)_+_var(--dsh-frame-top-clearance,0px))]
    [.ling-plugin-manager-page-page-bar[data-compact]:not([data-natural])_&]:items-center
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-bar-with-tabs_&]:items-center`,
  pageBody: `ling-plugin-manager-page-page-body [.ling-plugin-manager-page-page>&]:flex-1
    [.ling-plugin-manager-page-page>&]:min-h-0
    [.ling-plugin-manager-page-page>&]:[width:calc(100%_+_2_*_var(--plugin-page-inset))]
    [.ling-plugin-manager-page-page>&]:[max-width:none]
    [.ling-plugin-manager-page-page>&]:[margin-inline:calc(-1_*_var(--plugin-page-inset))]
    [.ling-plugin-manager-page-page>&]:flex [.ling-plugin-manager-page-page>&]:flex-col
    [.ling-plugin-manager-page-page>&]:items-center [.ling-plugin-manager-page-page>&]:gap-8
    [.ling-plugin-manager-page-page>&]:box-border
    [.ling-plugin-manager-page-page>&]:[padding:0_var(--plugin-page-inset)_48px]
    [.ling-plugin-manager-page-page>&]:overflow-x-hidden [.ling-plugin-manager-page-page>&]:overflow-y-auto
    [.ling-plugin-manager-page-page>&]:relative
    [.ling-plugin-manager-page-page>&]:[scroll-padding-top:var(--plugin-header-scroll-padding,0px)]
    [.ling-plugin-manager-page-page>:not(.ling-plugin-manager-page-page-body)+&]:pt-8 [&>*]:flex-none [&>*]:w-full
    [&>*]:max-w-[960px]`,
  pageHeading: `[.ling-plugin-manager-page-page-bar[data-natural]_&]:contents min-w-0 max-w-full [order:1]
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:absolute
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:w-px
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:h-px
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:overflow-hidden
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:[clip:rect(0_0_0_0)]
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:whitespace-nowrap
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-bar-with-tabs_&]:basis-full`,
  pageTabs: `[.ling-plugin-manager-page-page-bar[data-natural]_&]:z-2
    [.ling-plugin-manager-page-page-bar[data-natural]_&]:pointer-events-none flex [order:3] [flex:1_1_100%]
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:[order:1]
    [.ling-plugin-manager-page-page-bar-with-tabs[data-compact]:not([data-natural])_&]:flex-none
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-bar-with-tabs_&]:[order:2]
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-bar-with-tabs_&]:flex-none`,
  pageTabList: `[.ling-plugin-manager-page-page-bar[data-natural]_&]:pointer-events-auto w-fit min-w-[240px]
    [@container_plugin-page-bar_(width_<_372px)]:min-w-0`,
  pageTitle: 'm-0 text-xl font-medium leading-7',
  pageIntro: `flex items-center gap-1 mx-0 mt-1 mb-0 text-sm leading-5 text-muted-foreground
    [.ling-plugin-manager-page-page-bar[data-compact]:not([data-natural])_&]:hidden`,
  infoButton: 'flex-none w-5 h-5 p-0 text-muted-foreground',
  toolbar: `flex [flex:0_1_auto] flex-wrap items-center justify-end [gap:8px_16px] min-w-0 whitespace-nowrap [order:2]
    [&[hidden]]:hidden
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-bar-with-tabs_&]:[order:3]
    [@container_plugin-page-bar_(width_<_600px)]:shrink-0 [@container_plugin-page-bar_(width_<_600px)]:max-w-full`,
  addMenu: `w-[320px] [max-width:calc(100vw_-_48px)] [&_[role='menuitem']]:h-18 [&_[role='menuitem']]:box-border
    [&_[role='menuitem']]:gap-2.5 [&_[role='menuitem']]:px-3 [&_[role='menuitem']]:py-1.5`,
  addMenuItem: 'flex flex-col gap-0.5 [white-space:normal]',
  addMenuDescription: `[display:-webkit-box] max-h-9 overflow-hidden wrap-anywhere text-xs leading-4.5 text-muted-foreground
    [-webkit-box-orient:vertical] [-webkit-line-clamp:2]`,
  status: 'm-0 text-sm leading-5 text-muted-foreground',
  empty: 'm-0 text-sm leading-5 text-muted-foreground',
  failure: `flex items-start gap-2 box-border px-3.5 py-3
    [border:1px_solid_color-mix(in_srgb,var(--destructive)_18%,transparent)]
    rounded-lg [background:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]`,
  failureIcon: 'flex-none my-1.5 text-destructive',
  failureBody: 'flex flex-1 flex-col gap-1.5 min-w-0',
  failureHead: 'flex flex-wrap items-start [gap:4px_12px]',
  failureText: '[flex:1_1_240px] min-w-0 m-0 py-1 text-sm leading-5 text-foreground',
  failureRetry: 'flex-none whitespace-nowrap',
  failureList: 'flex flex-col gap-2 m-0 px-0 pt-0 pb-1 [list-style:none] text-xs leading-4.5 wrap-anywhere',
  failureName: 'block font-medium text-foreground',
  failureMessage: 'block text-muted-foreground',
  statusWithDot: 'inline-flex items-center gap-1.5',
  group: 'flex flex-col gap-2',
  groupHead: 'flex items-center gap-2',
  groupTitle: 'flex-1 m-0 text-sm leading-5.5 font-medium',
  groupMore: 'flex-none gap-1 [margin-inline-end:-8px] px-2 py-0',
  moreHead: `items-center gap-2 flex [padding-top:var(--plugin-page-top-inset)]
    [[data-platform='darwin']_&]:[padding-top:calc(var(--plugin-page-top-inset)_+_var(--dsh-frame-top-clearance,0px))]`,
  moreBack: 'w-7 p-0',
  statusTag: 'h-4.5 px-[7px] py-0 text-xs leading-[1]',
  card: `ling-plugin-manager-page-card data-[plugin-highlight]:ring-2 data-[plugin-highlight]:ring-ring
    min-w-0 [margin:0_-8px] rounded-xl`,
  iconButton: `focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1 inline-flex items-center justify-center w-7 h-7 border-0
    rounded-sm bg-transparent text-muted-foreground cursor-pointer
    [&:active:not(:disabled)]:[background:var(--secondary)]
    [@media(hover:hover)]:[&:hover:not(:disabled)]:bg-accent
    [@media(hover:hover)]:[&:hover:not(:disabled)]:text-muted-foreground disabled:opacity-50
    disabled:cursor-default`,
  cards: 'm-0 p-0 [list-style:none] flex flex-col gap-0.5',
  cardHead: 'flex items-center [gap:var(--card-head-gap)] [padding:var(--card-head-inset)]',
  cardIcon: `inline-flex flex-none items-center justify-center [width:var(--card-icon-size)] [height:var(--card-icon-size)]
    [border:1px_solid_var(--input)] rounded-lg text-muted-foreground`,
  reason: `[.ling-plugin-manager-page-card>&]:[padding:0_var(--card-head-inset)_var(--card-head-inset)_calc(var(--card-head-inset)_+_var(--card-icon-size)_+_var(--card-head-gap))]
    m-0 text-xs leading-4.5 text-destructive wrap-anywhere whitespace-pre-wrap`,
  packageImage: 'object-contain',
  cardMain: 'flex-1 min-w-0 flex flex-col gap-1',
  titleRow: 'flex items-center flex-wrap gap-2 min-w-0',
  cardTitle: 'text-sm leading-5 font-medium overflow-hidden text-ellipsis whitespace-nowrap',
  cardLink: 'relative active:[background:var(--secondary)] hover:bg-accent',
  cardOpen: `h-auto min-w-0 max-w-full justify-start p-0 border-0 bg-transparent text-inherit [font:inherit] text-sm leading-5 font-medium
    text-left cursor-pointer [&::after]:content-[''] [&::after]:absolute [&::after]:inset-0
    [&::after]:rounded-xl focus-visible:outline-none
    [&:focus-visible::after]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:focus-visible::after]:outline-offset-2`,
  cardDesc: `text-sm leading-4.5 text-muted-foreground [display:-webkit-box]
    [-webkit-box-orient:vertical] [-webkit-line-clamp:1] overflow-hidden`,
  skeletonFill: 'bg-accent',
  skeletonText: 'flex items-center h-[1lh]',
  skeletonBar: 'w-full h-3 rounded-sm',
  skeletonHeading: 'w-12',
  skeletonTitle: '[width:min(144px,60%)]',
  skeletonDescription: '[width:min(280px,85%)]',
  skeletonIcon: '[border-color:transparent]',
  skeletonActions: '[width:calc(36px_+_var(--bundle-toggle-gap)_+_var(--bundle-progress-size))] h-5',
  cardEnd: 'relative z-1 inline-flex flex-none items-center gap-2',
  bundleToggle: 'inline-flex items-center [gap:var(--bundle-toggle-gap)]',
  toggleProgress: 'inline-flex [width:var(--bundle-progress-size)] [height:var(--bundle-progress-size)]',
  progressAnnouncement: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  addButton: `h-8 px-3 py-0 [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-head_&]:w-8
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-head_&]:min-w-8
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-head_&]:px-0`,
  addPrimary: `h-8 px-3 py-0 [border-top-right-radius:0] [border-bottom-right-radius:0]
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-head_&]:w-8
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-head_&]:min-w-8
    [@container_plugin-page-bar_(width_<_600px)]:[.ling-plugin-manager-page-page-head_&]:px-0`,
  addMore: `h-8 px-3 py-0 w-8 p-0
    [border-left:1px_solid_color-mix(in_srgb,var(--primary-foreground)_30%,transparent)]
    [border-top-left-radius:0] [border-bottom-left-radius:0]`,
  addGroup: 'inline-flex flex-none items-stretch',
  iconWrap: 'inline-flex',
  danger: `text-destructive
    [--dsh-button-outline-color:color-mix(in_srgb,var(--destructive)_30%,transparent)]
    [--accent:color-mix(in_srgb,var(--destructive)_8%,transparent)]`,
  detailActions: 'flex flex-none items-center gap-4',
  actions: 'flex items-center gap-4',
  deleteButton: `inline-flex items-center justify-center w-7 h-7 border-0 rounded-sm bg-transparent
    text-destructive cursor-pointer
    [&:active:not(:disabled)]:[background:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]
    [@media(hover:hover)]:[&:hover:not(:disabled)]:[background:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]
    disabled:opacity-50 disabled:cursor-default
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1`,
  subLabel: '[.ling-plugin-manager-page-parts-head_&]:m-0',
  partsFilter: 'w-[200px] [@media(pointer:coarse)]:[&_input]:text-base',
  installDialog: '[width:min(560px,100%)] [max-height:min(800px,100%)]',
  installContent: 'min-h-0 overflow-y-auto',
  updateContent: 'min-h-0 overflow-y-auto',
  installBody: 'flex flex-col gap-3 min-w-0',
  installFooter: 'flex flex-1 flex-col gap-5 min-w-0',
  templateHint: '[margin:-4px_0_0] text-xs leading-4.5 text-muted-foreground',
  installLocation: 'm-0 text-xs leading-4.5 text-muted-foreground wrap-anywhere',
  installField: `flex flex-col gap-1.5 text-sm [&_input[type='text']]:h-10 [&_input[type='text']]:px-3.5
    [&_input[type='text']]:py-0 [&_input[type='text']]:[border:1px_solid_var(--border)]
    [&_input[type='text']]:rounded-md [&_input[type='text']]:outline-none
    [&_input[type='text']]:[background:var(--card)] [&_input[type='text']]:[font:inherit]
    [&_input[type='text']]:text-sm [&_input[type='text']]:text-foreground
    [&_input[type='text']:focus]:[border-color:var(--primary)]
    [&_input[type='text']:focus]:inset-ring-1 [&_input[type='text']:focus]:inset-ring-ring
    [&_input[type='text'][aria-invalid='true']]:[border-color:var(--destructive)]
    [&_input[type='text'][aria-invalid='true']]:shadow-none
    [&_input[type='text'][aria-invalid='true']:focus]:inset-ring-1 [&_input[type='text'][aria-invalid='true']:focus]:inset-ring-ring
    [@media(pointer:coarse)]:[&_input[type='text']]:text-base`,
  registryCustomField: `focus:[border-color:var(--primary)]
    [&[aria-invalid='true']]:[border-color:var(--destructive)]
    [&[aria-invalid='true']]:shadow-none
    [&[aria-invalid='true']:focus]:inset-ring-1 [&[aria-invalid='true']:focus]:inset-ring-ring
    h-8 ml-6.5 px-2.5 py-0`,
  guideToggle: 'ling-plugin-manager-page-guide-toggle inline-flex items-center self-start gap-1 mt-1 p-0',
  guideChevron: `[transition:transform_160ms_ease]
    [.ling-plugin-manager-page-guide-toggle[aria-expanded='true']_&]:[transform:rotate(180deg)]
    [.ling-plugin-manager-page-registry-toggle[aria-expanded='true']_&]:[transform:rotate(180deg)]`,
  guide: `flex flex-col gap-2.5 px-3.5 py-2 [border:1px_solid_var(--border)]
    rounded-lg [background:var(--background)]`,
  guideHint: 'mx-0 mt-1.5 mb-0 text-xs leading-4.5 text-muted-foreground',
  installSafety: `flex items-start gap-2 m-0 px-3 py-2.5 rounded-md
    [background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)] text-xs leading-4.5 text-muted-foreground
    [&>svg]:flex-none [&>svg]:mt-0.5 [&>svg]:text-amber-500`,
  installSafetyText: 'flex flex-col gap-1 min-w-0',
  guideList: 'flex flex-col gap-0.5 m-0 p-0 [list-style:none]',
  guideItem: 'flex items-start gap-2.5 px-0 py-2 [&>button]:self-center',
  guideMain: 'flex flex-1 flex-col gap-0 min-w-0',
  guideTitle: 'text-sm font-medium leading-5 text-foreground',
  guideExample: `text-xs leading-5 text-muted-foreground wrap-anywhere
    [&_code]:[font-family:var(--font-mono)]`,
  guideExampleLabel: 'text-muted-foreground',
  optionsRow: 'flex flex-wrap items-center justify-between [gap:8px_12px]',
  registryToggle: `ling-plugin-manager-page-registry-toggle inline-flex items-center gap-1.5 h-7 pl-2.5 pr-2 py-0 
    disabled:cursor-default disabled:opacity-60
    [&[aria-expanded='true']]:[border-color:var(--input)]
    [&[aria-expanded='true']]:[background:var(--card)]`,
  registryChosen: 'font-medium text-foreground',
  registryOption: `ling-plugin-manager-page-registry-option flex flex-col gap-1 px-2.5 py-2 border-0
    rounded-md cursor-pointer hover:bg-accent [label&]:flex-row [label&]:items-start
    [label&]:gap-2.5 [&_[role=radio]]:mt-0.5`,
  registryTitle: 'flex flex-wrap items-center gap-2 text-sm leading-5 text-foreground',
  registryHint: `text-xs leading-4.5 text-muted-foreground wrap-anywhere
    [.ling-plugin-manager-page-registry-option>&]:ml-6.5`,
  registryCustomPick: 'flex items-start gap-2.5 cursor-pointer',
  inputError: `[.ling-plugin-manager-page-registry-option>&]:ml-6.5 [margin:-4px_0_0] text-xs leading-4.5
    text-destructive`,
  wide: 'w-full h-10 justify-center [.ling-plugin-manager-page-wizard>&]:flex-none',
  wizard: 'ling-plugin-manager-page-wizard flex flex-auto flex-col gap-4 min-w-0 min-h-0 px-5 pt-4 pb-0',
  wizardScroll: 'flex flex-auto flex-col gap-4 min-h-0 [margin:-4px] p-1 overflow-y-auto [&>*]:flex-none',
  wizardHead: 'flex items-center justify-between min-h-6',
  wizardBack: 'inline-flex items-center gap-1 p-0',
  wizardClose: 'inline-flex items-center justify-center w-6 h-6 p-0 text-muted-foreground',
  wizardHero: 'flex flex-col items-center gap-2.5 px-0 pt-2 pb-1 text-center',
  wizardIcon: `inline-flex items-center justify-center w-11 h-11 text-muted-foreground
    data-[state=done]:text-green-500
    data-[state=error]:text-amber-500`,
  wizardTitle: 'm-0 text-lg leading-6.5 font-semibold',
  wizardSub: 'm-0 text-sm leading-5 text-muted-foreground wrap-anywhere',
  subject: `flex flex-col items-center gap-1.5 p-4 [border:1px_solid_var(--input)]
    rounded-lg text-center`,
  subjectName: 'm-0 text-base leading-5.5 font-semibold wrap-anywhere',
  subjectSpec: `m-0 [font-family:var(--font-mono)] text-xs leading-4.5
    text-muted-foreground wrap-anywhere`,
  subjectDesc: 'm-0 text-sm leading-5 text-muted-foreground wrap-anywhere',
  subjectMeta: 'm-0 text-sm leading-5 text-muted-foreground wrap-anywhere',
  wizardFoot: 'flex items-center justify-between gap-3',
  footAction: 'h-8',
  detailsToggle: 'ling-plugin-manager-page-details-toggle inline-flex items-center gap-1 p-0',
  detailsChevron: `[transition:transform_160ms_ease]
    [.ling-plugin-manager-page-details-toggle[aria-expanded='true']_&]:[transform:rotate(180deg)]
    motion-reduce:transition-none
    [.ling-plugin-manager-page-version-summary[aria-expanded='true']_&]:[transform:rotate(180deg)]
    [.ling-plugin-manager-page-version-summary-end_[aria-expanded='true']_&]:[transform:rotate(180deg)]`,
  detailsBody: 'flex flex-col gap-2 min-w-0',
  wizardActions: 'flex items-center gap-2',
  run: 'flex flex-col gap-1 min-w-0',
  attemptBadge: `self-start m-0 px-1.5 py-0 rounded-sm [background:var(--card)]
    text-xs leading-4.5 text-muted-foreground`,
  result: `m-0 px-3 py-2 rounded-md text-sm leading-5
    [background:color-mix(in_srgb,var(--color-green-500)_10%,transparent)] text-foreground`,
  resultWarn: `m-0 px-3 py-2 rounded-md text-sm leading-5
    [background:color-mix(in_srgb,var(--color-green-500)_10%,transparent)] text-foreground
    [background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]`,
  approval: `flex flex-col gap-2 px-3.5 py-3
    [border:1px_solid_color-mix(in_srgb,var(--color-amber-500)_40%,transparent)]
    rounded-lg [background:color-mix(in_oklab,_var(--color-amber-500)_10%,_transparent)]`,
  approvalTitle: 'm-0 text-sm font-semibold text-foreground',
  approvalText: 'm-0 text-sm leading-4.5 text-muted-foreground',
  approvalCaution: 'm-0 text-sm leading-4.5 font-medium text-muted-foreground',
  approvalList: `flex flex-wrap gap-1.5 m-0 p-0 [list-style:none] [&_code]:inline-block [&_code]:px-2 [&_code]:py-0.5
    [&_code]:rounded-sm [&_code]:[background:var(--card)]
    [&_code]:[font-family:var(--font-mono)] [&_code]:text-xs [&_code]:text-foreground`,
  terminal: `[--dsl-terminal-font:400_var(--dsh-code-font-size,_12px)_/_1.5_var(--dsh-font-family-code,_var(--font-mono))] [--dsl-terminal-line-height:18px]
    [--dsl-terminal-output-max-height:240px] mx-0 mt-1 mb-0 [border:1px_solid_var(--border)]`,
  dependents: 'mx-0 mt-2 mb-0 pl-4.5 text-sm leading-5 text-muted-foreground',
  dangerButton: `[--primary:var(--destructive)]
    [--primary:var(--destructive)]`,
  detail: 'ling-plugin-manager-page-detail flex flex-col',
  detailTop: `flex [padding-top:var(--plugin-page-top-inset)] flex-col
    [[data-platform='darwin']_&]:[padding-top:calc(var(--plugin-page-top-inset)_+_var(--dsh-frame-top-clearance,0px))]`,
  crumb: 'inline-flex items-center gap-1.5 p-0 text-muted-foreground',
  crumbIcon: '[transform:rotate(90deg)]',
  detailHead: 'flex items-center justify-between gap-3 mx-0 mt-8 mb-0',
  detailMain: 'flex flex-col gap-2 min-w-0 mt-5',
  detailTitle: 'm-0 text-xl leading-7 font-medium',
  versionTag: 'flex-none tabular-nums',
  detailDesc: 'm-0 text-muted-foreground text-sm leading-5.5 [.ling-plugin-manager-page-detail>&]:mt-3',
  detailName: `m-0 text-xs leading-4.5 text-muted-foreground wrap-anywhere
    [&_code]:[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)]`,
  detailSections: 'flex flex-col gap-8 mt-8',
  detailSection: 'flex flex-col gap-3',
  sectionHead: 'flex items-baseline gap-2.5',
  sectionTitle: 'm-0 text-sm leading-5 font-medium',
  sectionCount: 'text-xs leading-4.5 text-muted-foreground',
  facts: `m-0 [&_div]:flex [&_div]:items-center [&_div]:justify-between [&_div]:gap-4 [&_div]:min-h-11 [&_div]:px-0.5
    [&_div]:py-2 [&_div]:[border-bottom:1px_solid_var(--border)] [&_dt]:flex-none [&_dt]:text-sm
    [&_dt]:leading-5 [&_dt]:text-muted-foreground [&_dd]:min-w-0 [&_dd]:m-0 [&_dd]:text-sm
    [&_dd]:leading-5 [&_dd]:text-end [&_dd]:wrap-anywhere [&_code]:px-1.5 [&_code]:py-0.5
    [&_code]:rounded-sm [&_code]:bg-muted
    [&_code]:[box-decoration-break:clone]
    [&_code]:[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)] [&_code]:text-xs`,
  cardArrow: 'flex-none text-muted-foreground',
  rows: 'flex flex-col m-0 p-0 [list-style:none]',
  row: `ling-plugin-manager-page-row px-0.5 py-3 [border-bottom:1px_solid_var(--border)]
    last:[border-bottom:0]`,
  rowLine: 'flex items-center gap-4 min-w-0',
  rowIcon: `inline-flex flex-none items-center justify-center w-10 h-10 [border:1px_solid_var(--input)]
    rounded-md text-muted-foreground`,
  rowMain: 'flex flex-1 flex-col gap-0.5 min-w-0',
  rowId: `text-sm leading-5 font-medium text-foreground wrap-anywhere
    [.ling-plugin-manager-page-row[data-state='off']_&]:text-muted-foreground
    [@media(hover:hover)]:[.ling-plugin-manager-page-row-open:hover_&]:underline
    [@media(hover:hover)]:[.ling-plugin-manager-page-row-open:hover_&]:[text-underline-offset:3px]`,
  rowModule: `[font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)] text-xs leading-4
    text-muted-foreground wrap-anywhere`,
  rowOpen: 'ling-plugin-manager-page-row-open inline-flex items-center gap-0.5 p-0 text-left',
  rowOpenIcon: `flex-none text-muted-foreground
    [@media(hover:hover)]:[.ling-plugin-manager-page-row-open:hover_&]:text-foreground`,
  rowState: `inline-flex flex-none items-center gap-1.5 text-sm leading-4.5 text-muted-foreground whitespace-nowrap
    [.ling-plugin-manager-page-row[data-state='failed']_&]:text-destructive`,
  rowFailure: 'ml-14 mr-0 mt-1 mb-0 text-xs leading-4.5 text-destructive wrap-anywhere',
  toolbarLabel: '[@container_plugin-page-bar_(width_<_600px)]:hidden',
  updatesNote: `[@container_plugin-page-bar_(width_<_600px)]:[order:3] [@container_plugin-page-bar_(width_<_600px)]:basis-full
    [@container_plugin-page-bar_(width_<_600px)]:min-w-0
    [@container_plugin-page-bar_(width_<_600px)]:[white-space:normal] text-xs leading-4.5
    text-muted-foreground
    data-[tone=info]:text-primary data-[tone=error]:text-destructive`,
  installedPanel: 'flex flex-col gap-8',
  tabPanel: 'flex flex-col gap-6',
  tabPage: 'flex flex-col gap-8',
  refreshCount: 'tabular-nums',
  versionPanel: `[container-type:inline-size] overflow-hidden [border:1px_solid_var(--border)]
    rounded-xl [background:var(--card)]`,
  versionSummary: `ling-plugin-manager-page-version-summary flex items-center gap-3 box-border w-full min-h-16 px-4 py-3
    text-left [&[aria-expanded='true']]:bg-muted [button&:focus-visible]:[outline-offset:-2px]`,
  versionGlyph: `inline-flex flex-none items-center justify-center w-8 h-8 rounded-full
    bg-muted text-muted-foreground 
    data-[tone=info]:[background:color-mix(in_srgb,var(--primary)_10%,transparent)]
    data-[tone=info]:text-primary
    data-[tone=success]:[background:color-mix(in_srgb,var(--color-green-500)_10%,transparent)]
    data-[tone=success]:text-green-500
    data-[tone=warn]:[background:color-mix(in_srgb,var(--color-amber-500)_12%,transparent)]
    data-[tone=warn]:text-amber-500
    data-[tone=error]:[background:color-mix(in_srgb,var(--destructive)_10%,transparent)]
    data-[tone=error]:text-destructive`,
  versionSummaryText: 'flex flex-1 flex-col gap-0.5 min-w-0',
  versionSummaryTitle: 'text-sm leading-5 font-medium',
  versionSummarySub: 'text-sm leading-4.5 text-muted-foreground wrap-anywhere',
  versionSummaryEnd: `ling-plugin-manager-page-version-summary-end inline-flex flex-none items-center gap-2 text-sm
    text-muted-foreground whitespace-nowrap`,
  versionBody: 'px-4 py-0 [border-top:1px_solid_var(--border)]',
  versionRows: 'flex flex-col m-0 p-0 [list-style:none]',
  versionRow: `ling-plugin-manager-page-version-row grid [grid-template-columns:minmax(0,1fr)_max-content_56px] items-center
    gap-4 min-h-7 px-0 py-3 [border-bottom:1px_solid_var(--border)] last:[border-bottom:0]
    [@container(max-width:460px)]:[grid-template-columns:minmax(0,1fr)_56px]
    [@container(max-width:460px)]:[gap:4px_12px]`,
  versionMain: `flex flex-1 flex-col gap-0.5 min-w-0 [@container(max-width:460px)]:[grid-column:1]
    [@container(max-width:460px)]:[grid-row:1]`,
  versionTitle: 'flex flex-wrap items-center gap-2',
  versionNumber: `[font-family:var(--font-mono)] text-sm leading-5 font-medium tabular-nums wrap-anywhere
    [.ling-plugin-manager-page-version-row[data-blocked]_&]:text-muted-foreground
    data-[old]:text-muted-foreground
    [.ling-plugin-manager-page-update-versions_&]:text-base
    [.ling-plugin-manager-page-update-versions_&]:leading-6
    [.ling-plugin-manager-page-update-versions_&]:text-foreground
    [.ling-plugin-manager-page-update-versions_&[data-old]]:text-muted-foreground`,
  versionNote: `m-0 text-xs leading-4.5 text-muted-foreground
    data-[tone=warn]:text-[color:var(--color-amber-500,var(--color-amber-500))]`,
  versionDate: `flex-none text-sm leading-4.5 text-muted-foreground tabular-nums
    [@container(max-width:460px)]:[grid-column:1] [@container(max-width:460px)]:[grid-row:2]`,
  versionAction: `flex flex-none justify-end min-w-14 [@container(max-width:460px)]:[grid-column:2]
    [@container(max-width:460px)]:[grid-row:1_/_span_2]`,
  versionLog: `block mt-1 [font-family:var(--font-mono)] text-xs leading-4
    text-muted-foreground wrap-anywhere whitespace-pre-wrap`,
  versionMeta: `flex flex-wrap items-center [gap:8px_24px] px-0 py-3 [border-top:1px_solid_var(--border)]
    [@container(max-width:460px)]:[gap:8px_16px] [@container(max-width:460px)]:[&>label]:basis-full`,
  versionFact: `inline-flex items-center gap-2 m-0 text-xs leading-4.5
    [&_dt]:text-muted-foreground [&_dd]:inline-flex [&_dd]:items-center [&_dd]:gap-1.5
    [&_dd]:m-0 [&_dd]:text-muted-foreground [&_dd]:tabular-nums`,
  versionHint: `inline-flex rounded-full 
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1`,
  versionSpacer: 'flex-1 [@container(max-width:460px)]:hidden',
  updateDialog: '[width:min(460px,100%)] [max-height:min(800px,100%)]',
  updateBody: 'flex flex-col gap-4 min-w-0',
  updateVersions: `ling-plugin-manager-page-update-versions flex items-center justify-center gap-4 px-4 py-5
    rounded-md bg-muted
    text-muted-foreground`,
  updateText: 'm-0 text-sm leading-5 text-muted-foreground',
  updateOutcome: 'flex items-start gap-3',
  updateOutput: `m-0 max-h-[200px] overflow-auto px-3 py-2.5 rounded-md
    bg-muted [font-family:var(--font-mono)] text-xs
    leading-4 text-muted-foreground whitespace-pre-wrap wrap-anywhere`,
  updateSteps: `flex flex-col gap-3 m-0 px-4 py-3 rounded-md
    bg-muted [list-style:none]`,
  updateStep: `ling-plugin-manager-page-update-step flex items-center gap-2.5 text-sm leading-5
    [&>:last-child]:min-w-0 [&>:last-child]:wrap-anywhere`,
  updateStepDot: `inline-flex flex-none items-center justify-center w-5 h-5 rounded-full text-muted-foreground
    
    [.ling-plugin-manager-page-update-step[data-state='done']_&]:[background:color-mix(in_srgb,var(--color-green-500)_12%,transparent)]
    [.ling-plugin-manager-page-update-step[data-state='done']_&]:text-green-500
    [.ling-plugin-manager-page-update-step[data-state='failed']_&]:[background:color-mix(in_srgb,var(--destructive)_10%,transparent)]
    [.ling-plugin-manager-page-update-step[data-state='failed']_&]:text-destructive
    [.ling-plugin-manager-page-update-step[data-state='unknown']_&]:[border:1px_solid_var(--input)]`,
  partsHead: 'ling-plugin-manager-page-parts-head',
  pageBarWithTabs: 'ling-plugin-manager-page-page-bar-with-tabs',
}

export default styles
