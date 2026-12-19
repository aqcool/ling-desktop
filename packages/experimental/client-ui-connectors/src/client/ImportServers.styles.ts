/** Tailwind utilities for ImportServers. */
const styles = {
  dialog: `[width:min(480px,100%)] [max-height:min(800px,100%)] 
    `,
  content: 'min-h-0 [margin-bottom:-4px] pb-1 overflow-y-auto',
  status: 'inline-flex items-center gap-1.5 m-0 text-sm leading-5 text-muted-foreground',
  preview: 'flex flex-col gap-3',
  sources: 'flex flex-wrap gap-1.5',
  panels: 'grid',
  panel: `flex flex-col [grid-area:1_/_1] gap-4 min-w-0 [max-height:min(388px,50vh)] [margin:-4px] p-1 overflow-y-auto
    [scroll-padding-block:4px] [&[aria-hidden='true']]:invisible [&[aria-hidden='true']]:opacity-0`,
  empty: 'm-0 min-w-0 text-sm leading-4.5 wrap-anywhere text-muted-foreground',
  groupTitle: 'm-0 min-w-0 text-sm leading-4.5 wrap-anywhere font-medium text-muted-foreground',
  group: 'flex flex-col gap-2',
  list: 'flex flex-col gap-3 m-0 p-0 [list-style:none]',
  item: 'flex flex-wrap items-start justify-between gap-y-1',
  pick: 'items-start min-w-0 font-medium [&>:first-child]:mt-0.5 [&>:last-child]:min-w-0 [&>:last-child]:wrap-anywhere',
  tags: 'flex flex-wrap [gap:4px_6px] min-w-0 ms-6 pt-[1px]',
  hint: 'inline-flex min-w-0 max-w-full p-0 ',
  tag: 'min-w-0 max-w-full',
  tagText: 'min-w-0 overflow-hidden text-ellipsis',
  buttons: 'flex flex-wrap justify-end gap-2 min-w-0 flex-1 items-center',
  actions: 'flex flex-wrap justify-end gap-2 min-w-0',
  picked: 'me-auto text-sm leading-5 text-muted-foreground',
  result: 'flex items-start gap-2',
  resultMark: 'inline-flex flex-none items-center h-5',
  resultText: 'flex flex-col gap-0.5 min-w-0 wrap-anywhere',
  resultName: 'text-sm font-medium leading-5 text-foreground',
  resultOutcome: 'text-sm leading-4.5 text-muted-foreground',
}

export default styles
