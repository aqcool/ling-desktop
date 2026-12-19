/** Tailwind utilities for ExecHostOption. */
const styles = {
  root: 'inline-flex flex-none items-center min-w-0',
  option: `ling-exec-host-option-option inline-flex items-center gap-1.5 max-w-[200px] h-8 px-2 has-[>svg]:px-2 py-0
    [font-family:inherit] font-normal text-muted-foreground whitespace-nowrap data-[selected]:max-w-[280px] disabled:cursor-progress
    [&_svg]:flex-none [@media(max-width:600px)]:max-w-30 [@media(max-width:600px)]:data-[selected]:max-w-[160px]`,
  name: `[flex:0_1_auto] min-w-0 overflow-hidden text-muted-foreground text-ellipsis
    [.ling-exec-host-option-option[data-selected]_&]:text-foreground`,
  directory: `[flex:0_1_auto] min-w-[4em] overflow-hidden text-muted-foreground
    [font-family:var(--font-mono)] text-ellipsis`,
  chevron: `flex-none text-muted-foreground [transition:transform_120ms_ease]
    [.ling-exec-host-option-option[data-open]_&]:[transform:rotate(180deg)]`,
  anchor: 'flex-none min-w-0',
  menu: '[width:min(320px,calc(100vw_-_24px))]',
  status: 'px-2 py-1.5 text-muted-foreground text-sm leading-5 [white-space:normal]',
  refusal: 'block px-0 py-0.5 text-destructive text-sm leading-5 [white-space:normal]',
  use: 'flex flex-1 items-baseline gap-2 min-w-0',
  useLabel: 'flex-none',
  usePath: `min-w-0 ml-auto overflow-hidden text-muted-foreground
    [font-family:var(--font-mono)] text-ellipsis whitespace-nowrap`,
}

export default styles
