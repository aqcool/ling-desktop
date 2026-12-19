/** Tailwind utilities for Dialog. */
const styles = {
  dialog: 'box-border [width:min(480px,100%)] max-h-full [border:1px_solid_var(--ring)]',
  content: 'flex flex-none flex-col w-full',
  header: 'flex items-center justify-between gap-2 px-6 pt-5.5 pb-3',
  title: 'm-0 min-w-0 text-base leading-6 font-medium text-foreground wrap-anywhere',
  close: 'box-border inline-flex flex-none items-center justify-center w-7 h-7 [margin-right:-6px] p-1.5',
  description: 'm-0 px-6 py-0 text-sm leading-5.5 text-muted-foreground',
  body: `flex [flex:0_1_auto] flex-col gap-4 min-h-0
    [padding:0_max(0px,calc(24px_-_var(--dialog-scrollbar-space,0px)))_0_24px] overflow-y-auto
    [scrollbar-gutter:stable] overscroll-contain 
    `,
  actions: 'box-border flex flex-none justify-end items-center w-full px-6 py-0 gap-2',
  primaryButton: `box-border min-w-18 h-9 rounded-md text-sm leading-5.5 px-4 py-0 font-medium
    [&:has(.ling-dialog-spinner)]:opacity-100`,
  secondaryButton: 'box-border min-w-18 h-9 px-3.5 py-0 [--dsh-button-outline-color:var(--border)]',
  danger: `text-destructive
    [--dsh-button-outline-color:color-mix(in_srgb,var(--destructive)_30%,transparent)]`,
  spinner: 'ling-dialog-spinner flex-none',
  field: 'flex flex-col gap-1.5 min-w-0 border-0 m-0 p-0',
  label: 'p-0 text-sm leading-5 text-foreground',
  hint: 'm-0 text-xs leading-4.5 text-muted-foreground',
  problem: 'm-0 text-xs leading-4.5 text-destructive',
  input: `box-border w-full min-w-0 h-10 px-3.5 py-0 [&::placeholder]:text-muted-foreground
    focus:[border-color:var(--primary)]
    disabled:text-muted-foreground disabled:cursor-default
    [.ling-dialog-path-row>&]:flex-1`,
  select: `box-border w-full min-w-0 [&[aria-expanded='true']]:[border-color:var(--primary)]
    [&[aria-expanded='true']]:inset-ring-1 [&[aria-expanded='true']]:inset-ring-ring
    focus-visible:[border-color:var(--primary)]
    disabled:text-muted-foreground disabled:cursor-default flex items-center
    justify-between gap-2 h-10 pl-3.5 pr-3 py-0 text-left`,
  selectValue: 'min-w-0 overflow-hidden text-ellipsis whitespace-nowrap',
  selectPlaceholder: 'text-muted-foreground',
  selectChevron: 'flex-none text-muted-foreground',
  selectMenu: '[max-height:min(320px,var(--dsh-anchored-max-height,100dvh))] overflow-y-auto',
  pathRow: 'ling-dialog-path-row flex items-center gap-2 min-w-0',
  pathButton: 'flex-none w-10 h-10 p-0 [--dsh-button-outline-color:var(--border)]',
  workspaceItem: 'flex flex-col gap-0.5 min-w-0 max-w-[320px]',
  workspacePath: `overflow-hidden text-ellipsis whitespace-nowrap text-xs leading-4.5
    text-muted-foreground`,
  choices: 'flex flex-col gap-2',
  choice: `box-border flex items-center gap-3 w-full px-3.5 py-3 text-left
    [&[aria-checked='true']]:[border-color:var(--primary)]
    [&[aria-checked='true']]:inset-ring-1 [&[aria-checked='true']]:inset-ring-ring`,
  choiceIcon: 'inline-flex flex-none items-center justify-center w-8 h-8 text-muted-foreground',
  ownerAvatar: 'block w-8 h-8 rounded-full  object-cover',
  choiceText: 'flex flex-col gap-0.5 min-w-0',
  choiceTitle: 'text-sm leading-5 font-medium',
  choiceDescription: 'text-xs leading-4.5 text-muted-foreground',
  group: 'flex flex-col gap-3',
  section: 'flex flex-col gap-3',
  sectionTitle: 'm-0 text-sm leading-5 font-medium text-foreground',
  scan: 'flex flex-col items-center gap-3 px-0 py-1 text-center',
  qrFrame: `flex items-center justify-center w-[200px] h-[200px] [border:1px_solid_var(--input)]
    rounded-lg [background:var(--background)] overflow-hidden`,
  qr: 'block w-full h-full',
  scanState: 'flex flex-col items-center gap-2 text-muted-foreground text-sm leading-5',
  scanWarning: 'text-amber-500',
  code: `m-0 text-sm leading-5 text-muted-foreground [&_strong]:[font-family:var(--font-mono)]
    [&_strong]:font-medium [&_strong]:text-foreground [&_strong]:[letter-spacing:0.04em]`,
  instruction: 'max-w-[340px] m-0 text-sm leading-5.5 text-foreground',
  linkActions: 'flex flex-wrap justify-center gap-2',
  linkAction: '[--dsh-button-outline-color:var(--border)]',
  waitLine: 'inline-flex items-center gap-1.5 m-0 text-sm leading-5 text-muted-foreground',
  failure: `flex flex-col gap-0.5 m-0 text-sm leading-5 text-destructive [&_small]:text-xs
    [&_small]:leading-4.5 [&_small]:text-muted-foreground [&_small]:wrap-anywhere`,
  botCard: `flex flex-col gap-1 px-3.5 py-3 [border:1px_solid_var(--border)]
    rounded-lg`,
  botTitle: 'flex flex-wrap items-center gap-2 text-sm leading-5 font-medium',
  botMeta: 'text-xs leading-4.5 text-muted-foreground wrap-anywhere',
  platformTag: 'h-4.5 px-[7px] py-0 text-xs leading-[1]',
  readiness: 'flex flex-col gap-2 text-sm leading-5',
  readinessLine: 'flex items-center gap-2 m-0 text-sm leading-5 text-muted-foreground [&>:first-child]:flex-none',
  issues: 'flex flex-col gap-2 m-0 p-0 [list-style:none]',
  issue: 'flex flex-col gap-0.5 pl-4.5',
  issueItems: `[font-family:var(--font-mono)] text-xs leading-4.5
    text-muted-foreground wrap-anywhere`,
  issueLink: `self-start text-primary font-medium no-underline
    focus-visible:[text-decoration:underline_dotted] focus-visible:[text-underline-offset:3px]
    hover:[text-decoration:underline_dotted] hover:[text-underline-offset:3px]`,
}

export default styles
