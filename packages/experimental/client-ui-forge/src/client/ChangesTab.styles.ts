/** Tailwind utilities for ChangesTab. */
const styles = {
  root: `[container:forge-changes_/_inline-size] [--forge-changes-bg:var(--background)]
    [--forge-fill:var(--card)]
    [--forge-diff-empty:color-mix(in_srgb,var(--accent)_50%,transparent)] flex flex-col
    h-full min-h-0 [background:var(--forge-changes-bg)] text-foreground text-xs leading-4.5`,
  header: `ling-changes-tab-header flex flex-none items-center gap-2 box-border relative min-h-11 pl-3.5 pr-2 py-0
    [border-bottom:1px_solid_var(--input)]`,
  headerIcon: 'inline-flex flex-none text-muted-foreground',
  headerName: 'flex [flex:0_1_auto] items-center gap-2 min-w-0',
  headerTitle: 'min-w-0 overflow-hidden text-sm font-medium leading-5 text-ellipsis whitespace-nowrap',
  headerNumber: 'flex-none text-muted-foreground [font-family:var(--font-mono)]',
  headerNote: '[flex:1_1_0] min-w-0 overflow-hidden text-muted-foreground text-ellipsis whitespace-nowrap',
  headerArrow: `flex-none text-muted-foreground
    [.ling-changes-tab-header:is([data-header-fold='2'],[data-header-fold='3'])_&]:hidden`,
  headerEnd: 'inline-flex flex-none items-center gap-1 ml-auto',
  commitSlot: 'inline-flex flex-none',
  foldCommits: '[.ling-changes-tab-header[data-header-fold="3"]_&]:hidden',
  compactIcon: `hidden
    [.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:inline-flex`,
  compactable: `[.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:justify-center
    [.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:gap-0
    [.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:w-7
    [.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:p-0`,
  compactText: `[.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:w-0
    [.ling-changes-tab-header:is([data-header-fold='1'],[data-header-fold='2'],[data-header-fold='3'])_&]:overflow-hidden`,
  restoreText: 'm-0 wrap-anywhere',
  toolbar: `ling-changes-tab-toolbar flex flex-none items-stretch box-border
    [border-bottom:1px_solid_var(--input)]`,
  lensCell: `hidden flex-none items-center box-border [width:var(--forge-tree-width)] px-2 py-0
    [border-inline-end:1px_solid_var(--input)]
    [.ling-changes-tab-toolbar[data-tree='right']_&]:[order:1]
    [.ling-changes-tab-toolbar[data-tree='right']_&]:[border-inline-start:1px_solid_var(--input)]
    [.ling-changes-tab-toolbar[data-tree='right']_&]:[border-inline-end:0]
    [@container_forge-changes_(min-width:760px)]:[.ling-changes-tab-toolbar:not([data-tree='hidden'])_&]:flex`,
  toolbarMain: 'ling-changes-tab-toolbar-main flex flex-1 items-center [gap:0_4px] box-border min-w-0 min-h-9.5 px-2 py-[5px]',
  lensMenu: `inline-flex
    [@container_forge-changes_(min-width:760px)]:[.ling-changes-tab-toolbar:not([data-tree='hidden'])_&]:hidden`,
  spacer: 'flex-1',
  progressSlot: `inline-flex flex-none min-w-0
    [.ling-changes-tab-toolbar-main:is([data-fold='2'],[data-fold='3'])_&_[data-forge-progress='full']]:hidden
    [.ling-changes-tab-toolbar-main:is([data-fold='2'],[data-fold='3'])_&_[data-forge-progress='compact']]:inline-flex`,
  foldTests: 'inline-flex flex-none min-w-0 [.ling-changes-tab-toolbar-main:is([data-fold="2"],[data-fold="3"])_&]:hidden',
  foldPlugins: `inline-flex flex-none min-w-0
    [.ling-changes-tab-toolbar-main:is([data-fold='1'],[data-fold='2'],[data-fold='3'])_&]:hidden`,
  lensSlot: 'inline-flex flex-none min-w-0',
  filesSlot: 'inline-flex flex-none min-w-0 [.ling-changes-tab-toolbar-main[data-fold="3"]_&]:shrink',
  select: `inline-flex [flex:0_1_auto] items-center gap-1 box-border min-w-0 h-7 pl-2 pr-1.5 py-0 whitespace-nowrap
    [&[aria-expanded='true']]:bg-accent disabled:text-muted-foreground
    disabled:cursor-default [@media(hover:hover)]:[&:disabled:hover]:bg-transparent [&_svg]:flex-none
    focus-visible:[outline-offset:-2px]`,
  counts: `ling-changes-tab-counts inline-flex flex-none gap-1.5 [font-family:var(--font-mono)]
    [@media(hover:hover)]:[@container_forge-changes_(max-width:380px)]:[.ling-changes-tab-file-header[data-forge-file-writes]:hover>&]:hidden`,
  deleted: `[.ling-changes-tab-counts>&]:[min-width:var(--forge-deleted-width,0)] [.ling-changes-tab-counts>&]:text-end
    text-destructive`,
  totals: 'px-1 py-0',
  added: 'text-green-500',
  tools: 'inline-flex flex-none items-center gap-0.5',
  tool: `ling-changes-tab-tool inline-flex flex-none items-center justify-center w-7 h-7 p-0
    [&[aria-pressed='true']]:bg-accent [&[aria-pressed='true']]:text-foreground
    [&[aria-expanded='true']]:bg-accent [&[aria-expanded='true']]:text-foreground data-[expanded]:bg-accent
    data-[expanded]:text-foreground disabled:text-muted-foreground disabled:cursor-default
    [&_svg]:w-[15px] [&_svg]:h-[15px]`,
  compareIcon: '[.ling-changes-tab-tool[aria-pressed="true"]_&]:[transform:rotate(90deg)]',
  more: 'hidden [.ling-changes-tab-toolbar-main:is([data-fold="1"],[data-fold="2"],[data-fold="3"])_&]:inline-flex',
  foldViews: '[.ling-changes-tab-toolbar-main:is([data-fold="1"],[data-fold="2"],[data-fold="3"])_&]:hidden',
  foldRefresh: '[.ling-changes-tab-toolbar-main[data-fold="3"]_&]:hidden',
  menuRow: 'flex items-center justify-between gap-3 min-w-0',
  menuPath: 'flex-1 min-w-0',
  menuList: 'min-w-[280px] [max-width:min(420px,80vw)]',
  notice: `flex flex-none items-center gap-2 px-3.5 py-2 [border-bottom:1px_solid_var(--input)]
    [background:var(--forge-fill)] text-muted-foreground [&>svg]:flex-none`,
  noticeAction: 'flex-none ml-auto',
  body: 'relative flex flex-1 min-h-0',
  treeToggle: 'hidden [@container_forge-changes_(min-width:760px)]:inline-flex',
  treePane: '[@container_forge-changes_(min-width:760px)]:[&:not([hidden])]:block',
  files: `[--forge-files-inset:10px] flex-1 box-border min-w-0 min-h-0 [padding:var(--forge-files-inset)] overflow-auto
    focus:outline-none [@container_forge-changes_(max-width:380px)]:[--forge-files-inset:6px]`,
  actions: 'flex gap-2',
  centered: `flex flex-1 flex-col items-center justify-center gap-2 box-border p-6 text-muted-foreground
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] text-center`,
  file: `ling-changes-tab-file overflow-clip [border:1px_solid_var(--border)]
    rounded-lg [background:var(--forge-changes-bg)] [.ling-changes-tab-file+&]:mt-3
    [@container_forge-changes_(max-width:380px)]:[.ling-changes-tab-file+&]:mt-2`,
  fileHeader: `ling-changes-tab-file-header sticky [top:calc(-1_*_var(--forge-files-inset,0px))] z-2 flex items-center gap-1.5
    box-border min-h-9 pl-2 pr-1 py-0 [border-bottom:1px_solid_var(--input)]
    [background:linear-gradient(var(--accent),var(--accent)),var(--forge-changes-bg)]
    [.ling-changes-tab-file:not([data-expanded])_&]:[border-bottom:0]`,
  fileToggle: `inline-flex flex-none items-center justify-center w-5 h-6 p-0 text-muted-foreground
    focus-visible:[outline-offset:-2px]`,
  fileTitle: 'flex [flex:1_1_0] items-center gap-1.5 min-w-0 overflow-hidden',
  fileIcon: 'flex-none',
  filePath: 'flex [flex:0_1_auto] min-w-0',
  fileSpacer: 'flex-1 self-stretch',
  chevron: '[transition:transform_120ms_ease] [.ling-changes-tab-file:not([data-expanded])_&]:[transform:rotate(-90deg)]',
  changedTag: 'flex-none max-w-[30%]',
  changedText: 'min-w-0 overflow-hidden text-ellipsis',
  fileActions: `inline-flex flex-none items-center [@container_forge-changes_(max-width:380px)]:w-0
    [@container_forge-changes_(max-width:380px)]:[margin-inline-start:-6px]
    [@container_forge-changes_(max-width:380px)]:overflow-hidden
    [@container_forge-changes_(max-width:380px)]:opacity-0
    [@container_forge-changes_(max-width:380px)]:focus-within:w-auto
    [@container_forge-changes_(max-width:380px)]:focus-within:ms-0
    [@container_forge-changes_(max-width:380px)]:focus-within:overflow-visible
    [@container_forge-changes_(max-width:380px)]:focus-within:opacity-100
    [@media(hover:hover)]:[@container_forge-changes_(max-width:380px)]:[.ling-changes-tab-file-header:hover_&]:w-auto
    [@media(hover:hover)]:[@container_forge-changes_(max-width:380px)]:[.ling-changes-tab-file-header:hover_&]:ms-0
    [@media(hover:hover)]:[@container_forge-changes_(max-width:380px)]:[.ling-changes-tab-file-header:hover_&]:overflow-visible
    [@media(hover:hover)]:[@container_forge-changes_(max-width:380px)]:[.ling-changes-tab-file-header:hover_&]:opacity-100`,
  viewed: `ling-changes-tab-viewed relative inline-flex flex-none items-center gap-1.5 box-border h-6 pl-1.5 pr-2 py-0
    [border:1px_solid_var(--border)] rounded-sm text-muted-foreground
    whitespace-nowrap cursor-pointer select-none [&_input]:absolute [&_input]:inset-0 [&_input]:w-full
    [&_input]:h-full [&_input]:m-0 [&_input]:opacity-0 [&_input]:cursor-pointer [&:has(input:checked)]:bg-accent
    hover:text-foreground data-[disabled]:text-muted-foreground
    data-[disabled]:cursor-default [&[data-disabled]_input]:text-muted-foreground
    [&[data-disabled]_input]:cursor-default
    [&:has(input:focus-visible)]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:has(input:focus-visible)]:[outline-offset:-1px] [&_input:focus-visible]:outline-none
    [@container_forge-changes_(max-width:520px)]:justify-center [@container_forge-changes_(max-width:520px)]:w-7
    [@container_forge-changes_(max-width:520px)]:h-7 [@container_forge-changes_(max-width:520px)]:p-0
    [@container_forge-changes_(max-width:520px)]:[border-color:transparent]
    [@container_forge-changes_(max-width:520px)]:[background:none]
    [@container_forge-changes_(max-width:520px)]:[&:has(input:checked)]:justify-center
    [@container_forge-changes_(max-width:520px)]:[&:has(input:checked)]:w-7
    [@container_forge-changes_(max-width:520px)]:[&:has(input:checked)]:h-7
    [@container_forge-changes_(max-width:520px)]:[&:has(input:checked)]:p-0
    [@container_forge-changes_(max-width:520px)]:[&:has(input:checked)]:[border-color:transparent]
    [@container_forge-changes_(max-width:520px)]:[&:has(input:checked)]:[background:none]
    [@container_forge-changes_(max-width:520px)]:hover:bg-accent`,
  viewedMark: `inline-flex flex-none [&_svg]:w-[15px] [&_svg]:h-[15px]
    [.ling-changes-tab-viewed[data-checked]_&]:text-primary
    [.ling-changes-tab-viewed[data-disabled]_&]:text-inherit`,
  viewedLabel: '[@container_forge-changes_(max-width:520px)]:hidden',
  badge: `flex-none min-w-0 max-w-[50%] overflow-hidden px-1.5 py-0 rounded-sm [background:var(--forge-fill)]
    text-muted-foreground text-xs leading-4.5 text-ellipsis whitespace-nowrap
    [@container_forge-changes_(max-width:520px)]:relative
    [@container_forge-changes_(max-width:520px)]:[max-width:none]
    [@container_forge-changes_(max-width:520px)]:px-[5px] [@container_forge-changes_(max-width:520px)]:py-0
    [@container_forge-changes_(max-width:520px)]:[font-family:var(--font-mono)]
    [@container_forge-changes_(max-width:520px)]:cursor-default`,
  badgeLetter: 'hidden [@container_forge-changes_(max-width:520px)]:inline',
  badgeText: `[@container_forge-changes_(max-width:520px)]:absolute [@container_forge-changes_(max-width:520px)]:w-px
    [@container_forge-changes_(max-width:520px)]:h-px [@container_forge-changes_(max-width:520px)]:overflow-hidden
    [@container_forge-changes_(max-width:520px)]:[clip-path:inset(50%)]`,
  code: `ling-changes-tab-code overflow-x-auto text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal
    [&:not([data-wrap]):not([data-split])]:grid
    [&:not([data-wrap]):not([data-split])]:[grid-template-columns:minmax(max-content,100%)]
    [&[data-split][data-native-side="L"]_[data-diff-side="R"]]:select-none
    [&[data-split][data-native-side="L"]_[data-diff-side="R"]_*]:select-none
    [&[data-split][data-native-side="R"]_[data-diff-side="L"]]:select-none
    [&[data-split][data-native-side="R"]_[data-diff-side="L"]_*]:select-none`,
  unreached: '[height:calc(var(--forge-rows)_*_22px)]',
  line: `grid
    [grid-template-columns:var(--forge-number-width,3.5em)_var(--forge-number-width,3.5em)_1.4em_minmax(0,1fr)]
    box-border min-h-5.5 leading-5.5 whitespace-pre
    [.ling-changes-tab-code:not([data-wrap]):not([data-split])_&]:[grid-template-columns:var(--forge-number-width,3.5em)_var(--forge-number-width,3.5em)_1.4em_max-content]
    [.ling-changes-tab-code[data-wrap]_&]:whitespace-pre-wrap
    [.ling-changes-tab-code[data-single-side]_&]:[grid-template-columns:var(--forge-number-width)_1.4em_minmax(0,1fr)]
    [.ling-changes-tab-code[data-single-side]:not([data-wrap])_&]:[grid-template-columns:var(--forge-number-width)_1.4em_max-content]`,
  pair: `grid [grid-template-columns:minmax(0,1fr)_minmax(0,1fr)] min-h-5.5 leading-5.5 whitespace-pre
    [.ling-changes-tab-code[data-wrap]_&]:whitespace-pre-wrap`,
  cell: `ling-changes-tab-cell grid [grid-template-columns:var(--forge-number-width,3.5em)_minmax(0,1fr)] box-border
    min-w-0 [.ling-changes-tab-cell+&]:[border-left:1px_solid_var(--input)]`,
  text: `[.ling-changes-tab-cell_&]:overflow-hidden [.ling-changes-tab-code[data-wrap]_&]:wrap-anywhere pl-1.5 pr-4 py-0
    [.ling-changes-tab-code[data-split][data-review]_&]:[padding-left:calc(1.4em_+_6px)]
    [.ling-changes-tab-context_&]:text-muted-foreground`,
  number: `box-border pr-1.5 text-muted-foreground text-right select-none
    [.ling-changes-tab-add_&]:[background:var(--forge-diff-gutter)]
    [.ling-changes-tab-add_&]:text-[color:var(--forge-diff-marker)]
    [.ling-changes-tab-del_&]:[background:var(--forge-diff-gutter)]
    [.ling-changes-tab-del_&]:text-[color:var(--forge-diff-marker)]`,
  sign: `text-center select-none [.ling-changes-tab-add_&]:text-[color:var(--forge-diff-marker)]
    [.ling-changes-tab-del_&]:text-[color:var(--forge-diff-marker)]`,
  add: `ling-changes-tab-add [--forge-diff-gutter:color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]
    [--forge-diff-marker:var(--color-green-500)] [background:color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]`,
  del: `ling-changes-tab-del [--forge-diff-gutter:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]
    [--forge-diff-marker:var(--destructive)]
    [background:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]`,
  empty: '[background:var(--forge-diff-empty)]',
  notes: 'grid [grid-template-columns:minmax(0,1fr)_minmax(0,1fr)] [white-space:normal]',
  noteCell: `ling-changes-tab-note-cell grid [grid-template-columns:var(--forge-number-width,3.5em)_minmax(0,1fr)] min-w-0
    [.ling-changes-tab-note-cell+&]:[border-left:1px_solid_var(--input)]`,
  noteStack: 'ling-changes-tab-note-stack flex flex-col gap-2 min-w-0 [padding:8px_12px_10px_calc(1.4em_+_6px)] empty:p-0',
  gap: `flex items-center gap-1.5 box-border w-full min-h-6.5 m-0 px-3 py-0
    text-muted-foreground [font-family:var(--font-sans)] text-left
    disabled:cursor-progress focus-visible:[outline-offset:-2px]`,
  gapSteps: `flex items-center gap-1.5 box-border w-full min-h-6.5 m-0 px-3 py-0 border-0 [background:var(--forge-fill)]
    text-muted-foreground [font-family:var(--font-sans)] text-xs leading-4.5
    text-left gap-0.5 ps-[7px] [&>span]:ms-1`,
  fileNote: `flex items-center gap-1.5 box-border w-full min-h-6.5 m-0 px-3 py-0 border-0 [background:var(--forge-fill)]
    text-muted-foreground [font-family:var(--font-sans)] text-xs leading-4.5
    text-left`,
  gapStep: `inline-flex flex-none items-center justify-center w-5.5 h-5 p-0 disabled:cursor-progress
    focus-visible:[outline-offset:-2px]`,
  reviewNotice: 'flex flex-wrap items-center gap-2 p-2.5',
  headerAction: 'flex-none whitespace-nowrap',
  reviewFile: 'px-0 py-3 [&>h3]:mx-2.5 [&>h3]:my-0 [&>h3]:text-xs [&>h3]:font-medium [&>h3]:wrap-anywhere',
  threadCount: `flex-none h-5 px-1.5 py-0 text-primary whitespace-nowrap
    focus-visible:[outline-offset:-1px]`,
  threadCountNumber: 'hidden [@container_forge-changes_(max-width:479px)]:inline',
  threadCountText: '[@container_forge-changes_(max-width:479px)]:hidden',
  threadsToggle: 'inline-flex flex-none items-center gap-1.5 h-7 px-2 py-0 whitespace-nowrap [&[aria-pressed=\'true\']]:bg-accent',
  threadsTotal: `px-[5px] py-0 rounded-sm [background:var(--forge-fill)] text-muted-foreground
    text-xs leading-4`,
  annotation: `box-border [width:calc(100%_-_20px)] max-w-[720px] m-2.5 overflow-hidden
    [border:1px_solid_var(--input)] rounded-md
    [background:var(--background)] text-foreground text-sm font-normal font-sans [white-space:normal]
    [.ling-changes-tab-note-stack>&]:w-full [.ling-changes-tab-note-stack>&]:m-0`,
  outdatedAnnotations: '[border-top:1px_solid_var(--input)] [font-family:var(--font-sans)]',
  outdatedAnnotationsTitle: 'px-3 pt-2 pb-0 text-muted-foreground text-xs leading-4.5',
  lensFold: `[background:color-mix(in_srgb,var(--primary)_6%,var(--forge-fill))]
`,
  lensFoldText: 'flex-1 min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  lensFoldAction: 'flex-none text-primary',
  menuPlugins: `[&:has([role='menuitem'])]:mt-1 [&:has([role='menuitem'])]:pt-1
    [&:has([role='menuitem'])]:[border-top:1px_solid_var(--input)]`,
  context: 'ling-changes-tab-context',
}

export default styles
