/** Tailwind utilities for TextPreview. */
const styles = {
  preview: 'flex flex-auto flex-col min-w-0 h-full min-h-0',
  content: `relative isolate flex flex-auto min-w-0 min-h-0 [&>:first-child]:isolate [&>:first-child]:flex-auto
    [&>:first-child]:min-w-0 [--navigator-covered:initial]
    [&>[data-slot-factory='sidebar.files.navigator']]:[--navigator-covered:initial]
    [&>*]:[visibility:var(--navigator-covered,inherit)]
    [&:has(>[data-slot-factory='sidebar.files.navigator']>[data-files-navigator-mode='fill'])]:[--navigator-covered:hidden]
    [@media(width_<_768px)]:[&:has(>[data-slot-factory='sidebar.files.navigator']>[data-files-navigator-mode])]:[--navigator-covered:hidden]`,
  header: 'flex h-9 flex-none items-center gap-1 border-b border-border pl-4 pr-2.5',
  externalActions: `hidden flex-none items-center
    [&:has(>[data-slot]>[data-slot-item]>*,>[data-slot]>:not([data-slot-item]))]:flex`,
  path: 'mr-1 font-normal',
  changed: `flex flex-none gap-2.5 items-center m-0 px-2.5 py-1.5 text-muted-foreground text-xs
    bg-popover [border-bottom:1px_solid_var(--border)]`,
  body: `relative flex-auto min-h-0 m-0 p-0 overflow-auto [overflow-anchor:none]
    
    text-foreground
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]
    [font-family:var(--font-mono,ui-monospace,monospace)] leading-[1.6] whitespace-pre
    [&::-webkit-scrollbar-track]:m-0.5 [&:has([data-code-preview])]:flex [&:has([data-code-preview])]:flex-col
    [&:has([data-code-preview])]:overflow-hidden
    [&:has([data-pdf-preview])]:[background:var(--popover)]`,
  wrap: 'whitespace-pre-wrap [word-break:break-word]',
  textDocument: 'box-border min-w-full min-h-full p-2',
  page: 'm-0 text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal [white-space:inherit]',
  line: 'px-2.5 py-0',
  lineMark: `absolute left-0 [background:var(--accent)] pointer-events-none
    [animation:ling-line-mark-fade_2s_ease-in_forwards]`,
  empty: `flex flex-col gap-4 items-center justify-center box-border h-full px-6 py-0 text-muted-foreground
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] [font-family:var(--font-sans)] leading-[1.6]
    text-center [white-space:normal]`,
  emptyIcon: 'flex-none opacity-60 [filter:grayscale(1)]',
  emptyLine: 'm-0',
  retry: `inline-flex flex-none gap-1.5 items-center h-8 pl-3 pr-3.5 py-0
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] [font-family:inherit]`,
  titleIcon: 'flex-none',
  statusLine: `flex gap-2.5 items-center m-0 px-2.5 py-1.5 text-muted-foreground
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] leading-[1.6] [white-space:normal]`,
  status: 'flex flex-auto flex-col gap-2 items-center justify-center box-border h-full min-h-0 px-2.5 py-3',
  action: `px-2.5 py-1 [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))] [font-family:var(--font-sans,inherit)]
    [white-space:normal]`,
  more: `block mx-2.5 my-2 px-2.5 py-1 [font-family:var(--font-sans,inherit)] [white-space:normal]
    disabled:text-muted-foreground disabled:cursor-default`,
  tool: `size-7 shrink-0 p-0
    [&[data-textpreview-tool='auto-refresh'][aria-pressed='true']]:text-foreground
    [&[data-textpreview-tool='auto-refresh'][aria-pressed='true']]:bg-accent`,
  viewerTool: 'h-7 max-w-[140px] shrink-0 px-2 font-normal',
}

export default styles
