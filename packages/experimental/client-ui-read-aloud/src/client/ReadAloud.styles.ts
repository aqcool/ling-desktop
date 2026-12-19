/** Tailwind utilities for ReadAloud. */
const styles = {
  action: `inline-flex items-center justify-center flex-none w-7
    h-7 p-1.5 text-muted-foreground
    [&_svg]:flex-none [&_svg]:w-4
    [&_svg]:h-4 disabled:opacity-40 disabled:cursor-default
    data-[read-aloud=playing]:text-primary`,
  loading: `inline-flex items-center justify-center w-4 h-4 gap-0.5 [&_i]:w-0.5 [&_i]:h-[5px] [&_i]:rounded-xs
    [&_i]:bg-current [&_i]:opacity-30 motion-reduce:[&_i]:opacity-60`,
  playing: `inline-flex items-center justify-center w-4 h-4 gap-[1.5px] [&_i]:w-[1.5px] [&_i]:rounded-xs
    [&_i]:bg-current  [&_i:nth-child(1)]:h-[5px]
    [&_i:nth-child(5)]:h-[5px] [&_i:nth-child(2)]:h-[9px] [&_i:nth-child(4)]:h-[9px] [&_i:nth-child(3)]:h-3.5`,
  settings: 'grid gap-3 text-sm [&_p]:m-0',
  status: 'flex flex-wrap items-center [gap:8px_12px] text-muted-foreground',
  voice: `grid [grid-template-columns:100px_minmax(120px,280px)_auto] items-center justify-start gap-3 [&_select]:min-w-0
    [&_select]:[border:1px_solid_var(--border)] [&_select]:rounded-sm [&_select]:px-2.5
    [&_select]:py-1.5 [&_select]:bg-transparent [&_select]:text-inherit [&_select]:[font:inherit]
    [&_select:disabled]:opacity-50 [&_select:disabled]:cursor-default`,
  voiceError: '[grid-column:2_/_-1] text-destructive text-xs wrap-anywhere',
  billing: 'grid gap-1 text-xs text-muted-foreground',
  link: 'justify-self-start text-primary no-underline hover:underline',
}

export default styles
