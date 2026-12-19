/** Tailwind utilities for CordisRunRow. */
const styles = {
  card: 'ling-cordis-run-row-card flex flex-col gap-2',
  row: 'min-h-8 [.ling-cordis-run-row-card_&]:overflow-visible',
  icon: '[.ling-cordis-run-row-card_&]:text-primary',
  title: `[.ling-cordis-run-row-card_&]:flex-none
    [.ling-cordis-run-row-card_&]:text-primary
    [.ling-cordis-run-row-card_&]:text-sm [.ling-cordis-run-row-card_&]:font-medium
    [.ling-cordis-run-row-card_&]:leading-6`,
  content: 'flex-1 min-w-0',
  separator: `flex-none w-0.5 h-0.5 mx-2 my-0 rounded-full 
    [background:var(--primary)]`,
  summary: 'flex-1 min-w-0 overflow-hidden text-muted-foreground text-sm leading-6 text-ellipsis whitespace-nowrap',
  error: `flex-1 min-w-0 overflow-hidden text-muted-foreground text-sm leading-6 text-ellipsis whitespace-nowrap
    text-destructive`,
  status: `flex-none ml-2 text-muted-foreground text-xs leading-6
    [.ling-cordis-run-row-card[data-cordis-status='awaiting-approval']_&]:text-amber-500
    [.ling-cordis-run-row-card[data-cordis-status='client-pending']_&]:text-amber-500
    [.ling-cordis-run-row-card[data-cordis-status='running']_&]:text-green-500
    [.ling-cordis-run-row-card[data-cordis-status='failed']_&]:text-destructive`,
  inspect: `inline-flex items-center justify-center w-6 h-6 ml-1 p-0 
    text-muted-foreground opacity-0 focus-visible:opacity-100
    [@media(hover:hover)]:[.ling-cordis-run-row-card:hover_&]:opacity-100 [@media(hover:none)]:opacity-100`,
  message: `px-3 py-2 rounded-md [background:var(--secondary)]
    text-muted-foreground text-xs leading-4.5`,
  business: `ling-cordis-run-row-business min-w-0 overflow-hidden [border:1px_solid_var(--border)] rounded-lg
    bg-background`,
  output: `m-0 px-3 py-2.5 overflow-auto [border:1px_solid_var(--border)] rounded-md
    [background:var(--muted)] text-muted-foreground
    text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal whitespace-pre-wrap wrap-anywhere
    [.ling-cordis-run-row-business_&]:border-none [.ling-cordis-run-row-business_&]:rounded-none`,
}

export default styles
