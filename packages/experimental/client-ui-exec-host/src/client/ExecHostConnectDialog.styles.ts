/** Tailwind utilities for ExecHostConnectDialog. */
const styles = {
  dialog: `ling-exec-host-connect-dialog-dialog [.ling-exec-host-connect-dialog-dialog&]:[width:min(680px,100%)]
    [.ling-exec-host-connect-dialog-dialog&]:[height:min(500px,100%)]
    [.ling-exec-host-connect-dialog-dialog&]:
    [.ling-exec-host-connect-dialog-dialog&]:`,
  content: `ling-exec-host-connect-dialog-content [.ling-exec-host-connect-dialog-content&]:flex-1
    [.ling-exec-host-connect-dialog-content&]:min-h-0 [.ling-exec-host-connect-dialog-content&]:grid
    [.ling-exec-host-connect-dialog-content&]:[grid-template-rows:auto_minmax(0,1fr)]`,
  lead: 'm-0 text-foreground text-sm leading-5.5 [&[role="alert"]]:mt-2',
  stage: 'flex items-center gap-2 mt-5 text-muted-foreground text-sm leading-5',
  bar: 'flex-none w-full h-1.5 mt-2 [accent-color:var(--primary)]',
  log: `flex-1 min-h-0 flex flex-col-reverse mt-4 overflow-y-auto [scrollbar-gutter:stable]
    rounded-lg [background:var(--muted)]
    
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-2`,
  logCard: '[flex:1_0_auto] flex flex-col m-0 [&_pre]:[flex:1_0_auto]',
}

export default styles
