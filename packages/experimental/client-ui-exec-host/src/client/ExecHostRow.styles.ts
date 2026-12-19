/** Tailwind utilities for ExecHostRow. */
const styles = {
  place: `flex flex-wrap items-baseline min-w-0 h-[1lh] overflow-hidden whitespace-nowrap
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-1`,
  name: '[flex:0_1_auto] min-w-0 max-w-full overflow-hidden text-ellipsis',
  directory: `[flex:1_1_0] min-w-[5em] overflow-hidden text-muted-foreground text-ellipsis
    [&::before]:px-1 [&::before]:py-0 [&::before]:[content:'·'_/_'']`,
}

export default styles
