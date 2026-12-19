/** Tailwind utilities for VoiceInput. */
const styles = {
  trigger: 'w-7 p-0 flex-none',
  triggerAnchor: 'inline-flex flex-none',
  captureRow: 'flex items-center gap-3 w-full min-w-0 min-h-8.5',
  roundButton: 'w-8 h-8 p-0  flex-none',
  waveform: 'block flex-1 w-0 h-6 min-w-6 text-muted-foreground',
  activityMessage: `flex items-center gap-2 flex-1 min-w-0 text-xs text-muted-foreground overflow-hidden whitespace-nowrap
    text-ellipsis`,
  inlineAction: 'flex-none',
  preparation: `flex flex-col gap-2.5 p-3.5 mx-0 my-3 [border:1px_solid_var(--border)] rounded-lg
    text-sm [&_p]:m-0`,
  preparationActions: 'flex gap-2 empty:hidden',
  preparationError: 'text-destructive wrap-anywhere text-xs',
  downloadFailure: 'grid gap-1.5 wrap-anywhere',
  summaryRow: 'min-h-7 h-auto flex-wrap gap-1',
  summaryTitle: 'flex-1 min-w-0',
  metric: 'text-xs text-muted-foreground',
  selectionHint: 'flex flex-wrap [gap:4px_8px] m-0 text-xs text-muted-foreground',
  billing: 'grid gap-1 text-xs text-muted-foreground',
  link: 'justify-self-start text-primary no-underline hover:underline',
  progress: 'w-full h-1.5 [accent-color:var(--primary)]',
  steps: `[list-style:none] flex flex-col gap-3.5 px-0 pt-4 pb-0.5 m-0 [&_li]:flex [&_li]:items-start [&_li]:gap-2.5
    [&_li]:leading-4.5 [&_li>:first-child]:mt-px
    [&_li[data-step-state='pending']]:text-muted-foreground`,
  stepBody: 'flex-1 min-w-0',
  stepProgress: `flex flex-col gap-1.5 mt-1.5 [&_small]:text-xs [&_small]:text-muted-foreground
    [&_small]:wrap-anywhere`,
  preferences: `grid gap-3 text-sm mx-0 my-4.5 [&_label]:grid [&_label]:[grid-template-columns:100px_minmax(120px,280px)]
    [&_label]:items-center [&_label]:gap-3 [&_select]:[border:1px_solid_var(--border)]
    [&_select]:rounded-sm [&_select]:px-2.5 [&_select]:py-1.5 [&_select]:bg-transparent [&_select]:text-inherit
    [&_select]:[font:inherit] [&_select:disabled]:opacity-50 [&_select:disabled]:cursor-default [&_p]:m-0
    [@media(max-width:480px)]:[&_label]:[grid-template-columns:minmax(0,1fr)]
    [@media(max-width:480px)]:[&_label]:gap-1.5`,
  deviceRow: `grid [grid-template-columns:100px_minmax(120px,280px)] items-center gap-3
    [@media(max-width:480px)]:[grid-template-columns:minmax(0,1fr)] [@media(max-width:480px)]:gap-1.5`,
  sourceChoice: `[&_label]:grid [&_label]:[grid-template-columns:100px_minmax(120px,280px)] [&_label]:items-center
    [&_label]:gap-3 [&_select]:[border:1px_solid_var(--border)] [&_select]:rounded-sm
    [&_select]:px-2.5 [&_select]:py-1.5 [&_select]:bg-transparent [&_select]:text-inherit [&_select]:[font:inherit]
    grid gap-1.5 [@media(max-width:480px)]:[&_label]:[grid-template-columns:minmax(0,1fr)]
    [@media(max-width:480px)]:[&_label]:gap-1.5`,
  settingsCard: `[list-style:none] p-4 [border:1px_solid_var(--border)] rounded-lg [&>p]:text-sm
    [&>p]:text-muted-foreground [&>p]:mx-0 [&>p]:mt-2 [&>p]:mb-0`,
  setupEstimate: `grid gap-2.5 p-3 rounded-md bg-accent text-muted-foreground leading-[1.6] [&_dl]:grid [&_dl]:gap-1.5 [&_dl]:m-0
    [&_dl>div]:grid [&_dl>div]:[grid-template-columns:72px_minmax(0,1fr)] [&_dl>div]:gap-2.5
    [&_dt]:text-muted-foreground [&_dd]:m-0
    [&_small]:text-muted-foreground [&_small]:text-xs`,
  deviceField: 'ling-voice-input-device-field relative block min-w-0 [&_select]:w-full',
  deviceSelectMeter: '[.ling-voice-input-device-field_select&]:pr-18',
  deviceMeter: 'absolute top-1/2 right-6 inline-flex [transform:translateY(-50%)] pointer-events-none',
  deviceError: '[grid-column:2] min-w-0 text-destructive wrap-anywhere text-xs [@media(max-width:480px)]:[grid-column:1]',
  inputLevel: `inline-flex items-center gap-[3px] flex-none [&>span]:w-[3px] [&>span]:h-3 [&>span]:rounded-xs
    [&>span]:[background:var(--border)]
    [&>span[data-active='true']]:[background:var(--color-green-500)]`,
}

export default styles
