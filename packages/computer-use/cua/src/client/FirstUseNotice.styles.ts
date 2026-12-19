/** Tailwind utilities for FirstUseNotice. */
const styles = {
  root: 'flex flex-col items-center [padding:8px_calc(var(--dsh-composer-side-clearance)_+_16px)_12px]',
  card: `overflow-hidden w-full [max-width:var(--dsh-chat-content-width)] rounded-xl
    [background:var(--background)] shadow-md
    
    `,
  header: 'flex items-center gap-2 px-4 pt-3.5 pb-0 text-foreground',
  headerIcon: 'flex-none',
  title: 'm-0 text-foreground text-base font-medium leading-5.5',
  body: `flex flex-col gap-2.5 box-border [max-height:var(--dsh-composer-text-max-height)] overflow-y-auto px-4 pt-2.5
    pb-0`,
  lead: 'm-0 text-muted-foreground text-sm leading-5',
  hint: 'm-0 text-muted-foreground text-sm leading-5',
  list: 'flex flex-col gap-2 m-0 p-0 [list-style:none]',
  item: `flex items-start gap-2.5 text-sm leading-5 [&::before]:content-[''] [&::before]:flex-none
    [&::before]:w-[5px] [&::before]:h-[5px] [&::before]:mt-2 [&::before]:rounded-full
     [&::before]:[background:var(--muted-foreground)]`,
  itemContent: 'flex flex-col gap-0.5 min-w-0',
  itemLabel: 'text-foreground font-medium',
  itemBody: 'text-muted-foreground wrap-anywhere',
  actionRow: 'flex flex-wrap items-center justify-end gap-2 px-4 py-3.5',
  acknowledge: 'tabular-nums',
}

export default styles
