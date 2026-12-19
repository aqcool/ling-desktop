/** Tailwind utilities for JsonTree. */
const styles = {
  root: `[--json-tree-property:var(--accent-foreground)]
    [--json-tree-string:var(--destructive)] [--json-tree-number:var(--accent-foreground)]
    [--json-tree-keyword:var(--accent-foreground)]
    [--json-tree-punctuation:var(--muted-foreground)]
    [--json-tree-icon:var(--muted-foreground)] [--json-tree-hover:var(--accent)] min-w-0
    overflow-auto relative text-foreground [background:var(--background)]
    text-xs font-normal font-mono [overscroll-behavior-x:contain] overscroll-y-auto`,
  container: 'box-border w-full min-w-0 m-0 px-2 pt-1.5 pb-2 whitespace-pre',
  expandedTopLevel: `box-border w-full min-w-0 pl-3.5 pr-2 pt-1.5 pb-2
    [&:has(>.ling-json-tree-top-level-bracket[data-json-root-row][data-json-copy-active])]:[background:var(--json-tree-hover)]
    [@media(hover:hover)]:[&:has(>.ling-json-tree-top-level-bracket[data-json-root-row]:hover)]:[background:var(--json-tree-hover)]`,
  expandedTopLevelContainer: 'p-0',
  topLevelBracket: 'ling-json-tree-top-level-bracket [.ling-json-tree-row&]:ml-0 [.ling-json-tree-row&]:pl-0',
  children: 'm-0 p-0 [list-style:none]',
  row: `ling-json-tree-row relative box-border min-w-0 min-h-4 m-0 pl-2.5 pr-0 py-0 [list-style:none] wrap-anywhere
    whitespace-pre-wrap [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:absolute
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:z-0
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:top-0
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:right-0
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:left-0
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:[height:var(--json-tree-row-height,16px)]
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:[background:var(--json-tree-hover)]
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:content-['']
    [&:not(.ling-json-tree-top-level-bracket)[data-json-copy-active]::after]:pointer-events-none
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:absolute
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:z-0
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:top-0
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:right-0
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:left-0
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:[height:var(--json-tree-row-height,16px)]
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:[background:var(--json-tree-hover)]
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:content-['']
    [&:has(>.ling-json-tree-expander:focus-visible)::after]:pointer-events-none
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:absolute
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:z-0
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:top-0
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:right-0
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:left-0
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:[height:var(--json-tree-row-height,16px)]
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:[background:var(--json-tree-hover)]
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:content-['']
    [@media(hover:hover)]:[&:not(.ling-json-tree-top-level-bracket):hover:not(:has(.ling-json-tree-row:hover))::after]:pointer-events-none
    [&>span:not(.ling-json-tree-expander,.ling-json-tree-copy-slot)]:relative
    [&>span:not(.ling-json-tree-expander,.ling-json-tree-copy-slot)]:z-1
    [&:has(>.ling-json-tree-string-field)]:[--json-tree-row-height:100%]
    [@media(hover:none)]:[&:has(>.ling-json-tree-copy-slot)]:pr-6`,
  label: 'mr-[3px] text-[color:var(--json-tree-property)] font-normal',
  clickableLabel: 'cursor-pointer',
  stringValue: 'text-[color:var(--json-tree-string)]',
  stringField: 'ling-json-tree-string-field relative z-1 flow-root',
  stringText: `block [max-height:calc(var(--json-tree-collapsed-lines)_*_16px)] pl-3 overflow-hidden [text-indent:-12px]
    break-all`,
  stringRaw: `ml-3 mr-0 mt-1 mb-0 overflow-auto text-foreground [font:inherit] [overflow-wrap:normal] whitespace-pre
    [word-break:normal] data-[wrap=true]:wrap-anywhere data-[wrap=true]:whitespace-pre-wrap
    data-[wrap=true]:break-all`,
  stringActions: 'ling-json-tree-string-actions absolute top-px right-1 flex items-center justify-end gap-1 w-fit h-4',
  copySlot: `ling-json-tree-copy-slot [.ling-json-tree-string-actions>&]:opacity-100
    [.ling-json-tree-string-actions>&]:pointer-events-auto inline-flex w-5 h-4 opacity-0 pointer-events-none
    [.ling-json-tree-row>&]:absolute [.ling-json-tree-row>&]:z-2 [.ling-json-tree-row>&]:top-0
    [.ling-json-tree-row>&]:right-0 [.ling-json-tree-row:has(>.ling-json-tree-string-field)>&]:top-auto
    [.ling-json-tree-row:has(>.ling-json-tree-string-field)>&]:bottom-0
    [.ling-json-tree-row[data-json-copy-active]>&]:opacity-100
    [.ling-json-tree-row[data-json-copy-active]>&]:pointer-events-auto focus-within:opacity-100
    focus-within:pointer-events-auto
    [@media(hover:hover)]:[.ling-json-tree-row:hover:not(:has(.ling-json-tree-row:hover))>&]:opacity-100
    [@media(hover:hover)]:[.ling-json-tree-row:hover:not(:has(.ling-json-tree-row:hover))>&]:pointer-events-auto
    [@media(hover:none)]:opacity-100 [@media(hover:none)]:pointer-events-auto`,
  stringToggleSlot: `flex [float:right] items-end [height:calc(var(--json-tree-collapsed-lines)_*_16px)] ml-0.5
    [shape-outside:inset(calc((var(--json-tree-collapsed-lines)_-_1)_*_16px)_0_0)] pointer-events-none
    [.ling-json-tree-row:has(>.ling-json-tree-copy-slot)>.ling-json-tree-string-field_&]:pr-6`,
  stringToggle: 'inline-flex items-baseline gap-0.5 m-0 p-0 [text-indent:0] whitespace-nowrap pointer-events-auto',
  summary: 'block overflow-hidden text-ellipsis whitespace-nowrap',
  numberValue: 'text-[color:var(--json-tree-number)]',
  keywordValue: 'text-[color:var(--json-tree-keyword)]',
  otherValue: 'text-muted-foreground',
  punctuation: 'text-[color:var(--json-tree-punctuation)]',
  preview: 'text-[color:var(--json-tree-punctuation)]',
  previewProperty: 'text-[color:var(--json-tree-punctuation)]',
  previewEllipsis: 'text-muted-foreground',
  actionButton: `box-border inline-flex items-center justify-center w-5 h-4 m-0 p-0
    [&[aria-pressed='true']]:text-primary
    focus-visible:[outline-offset:-1px] data-[state=failed]:text-destructive`,
  expander: `ling-json-tree-expander absolute z-2 top-0 left-0 inline-flex items-center justify-start box-border w-2 h-4
    m-0 text-[color:var(--json-tree-icon)] select-none [&::before]:w-0 [&::before]:h-0
    [&::before]:[border-top:4px_solid_transparent] [&::before]:[border-bottom:4px_solid_transparent]
    [&::before]:[border-left:6px_solid_currentColor] [&::before]:content-[''] [&::before]:[transform:scale(0.75)]
    [&::before]:[transform-origin:33.333%_center]`,
  collapseIcon: '[&::before]:[transform:rotate(90deg)_scale(0.75)]',
  collapsedContent: 'mx-px my-0 text-[color:var(--json-tree-punctuation)] cursor-pointer [&::after]:[content:"…"]',
}

export default styles
