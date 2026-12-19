/** Tailwind utilities for ImportSessions. */
const styles = {
  row: 'flex items-center justify-between gap-6 px-0 py-4',
  rowText: 'min-w-0',
  rowTitle: 'text-sm leading-5',
  rowDescription: 'mt-1 text-muted-foreground text-xs leading-4.5',
  rowAction: 'inline-flex items-center justify-center flex-none h-9 min-w-14.5 px-3.5 py-0 whitespace-nowrap',
  dialog: '[width:min(420px,100%)]',
  form: 'flex flex-col gap-4',
  sourceBlock: 'flex flex-col gap-2',
  source: 'ling-import-sessions-source flex items-center gap-3 box-border w-full min-h-27 px-4 py-3',
  stack: 'flex-col justify-center gap-0.5 py-4.5 text-center',
  drop: `[border:1px_dashed_var(--input)] [font:inherit] cursor-pointer 
    focus-visible:[outline:3px_solid_var(--ring,var(--primary))]
    focus-visible:outline-offset-2`,
  dragging: `ling-import-sessions-dragging
    [.ling-import-sessions-source&]:[border:1px_dashed_var(--primary)]
    [.ling-import-sessions-source&]:[background:linear-gradient(color-mix(in_srgb,var(--primary)_8%,transparent)),color-mix(in_srgb,var(--background)_72%,transparent)]
    [.ling-import-sessions-source&]:[backdrop-filter:blur(6px)]`,
  replaceable: 'relative [border-width:1px] border-dashed',
  fileSelection: 'flex flex-col items-center gap-2 w-full min-w-0',
  fileText: `[.ling-import-sessions-selected-file_&]:flex-none [.ling-import-sessions-selected-file_&]:items-center
    [.ling-import-sessions-selected-file_&]:w-full flex flex-1 flex-col min-w-0`,
  concealed: 'invisible',
  replacementHint: 'absolute inset-0 flex flex-col items-center justify-center gap-0.5 px-4 py-4.5 [border-radius:inherit]',
  stackIcon: `flex-none mb-1 text-muted-foreground
    [.ling-import-sessions-dragging_&]:text-primary`,
  stackTitle: 'text-sm leading-5.5',
  stackHint: 'text-muted-foreground text-xs leading-4.5 wrap-anywhere',
  fileIcon: 'flex-none',
  fileName: 'max-w-full overflow-hidden whitespace-nowrap text-ellipsis text-sm leading-5.5',
  fileSize: 'text-muted-foreground text-xs leading-4.5 tabular-nums',
  changeFile: 'flex-none whitespace-nowrap',
  hiddenInput: 'hidden',
  field: 'flex flex-col gap-1.5 min-w-0',
  label: 'text-muted-foreground text-sm leading-5',
  workspaceButton: `flex items-center gap-2 box-border w-full h-9 px-3 py-0 text-left [&>svg]:flex-none
    focus-visible:[outline-offset:-2px]`,
  workspaceTitle: 'flex-1 min-w-0 overflow-hidden whitespace-nowrap text-ellipsis',
  workspaceChevron: 'text-muted-foreground',
  note: 'flex items-start gap-1 m-0 text-muted-foreground text-xs leading-4.5',
  noteIcon: 'flex-none mt-[3px]',
  noteLines: 'flex flex-col min-w-0',
  progressBlock: 'flex flex-col gap-2',
  progressText: 'text-muted-foreground text-sm leading-5 tabular-nums',
  progress: 'relative overflow-hidden w-full h-1 rounded-full  [background:var(--input)]',
  progressFill: `block h-full rounded-full  [background:var(--primary)]
    [transition:inline-size_0.2s_ease-out] motion-reduce:transition-none`,
  progressRun: `absolute inset-0 [transform-origin:left] [background:var(--primary)]
    motion-reduce:[transform:translateX(30%)_scaleX(0.4)]`,
  progressRunLate: 'motion-reduce:hidden',
  done: 'flex items-start gap-2.5',
  doneIcon: 'flex-none mt-0.5 text-green-500',
  summary: `flex flex-col gap-1.5 min-w-0 text-sm leading-5.5 text-foreground wrap-anywhere [&_p]:m-0
    [&>:is(.ling-import-sessions-summary-failed,.ling-import-sessions-summary-note)+:is(.ling-import-sessions-summary-failed,.ling-import-sessions-summary-note)]:[margin-top:-2px]`,
  summaryFailed: 'ling-import-sessions-summary-failed text-xs leading-4.5 text-destructive',
  summaryNote: `ling-import-sessions-summary-note text-xs leading-4.5 text-muted-foreground
    [text-wrap:pretty]`,
  signedOut: 'gap-2 py-1.5',
  signIn: 'flex-none whitespace-nowrap',
  portrait: `flex flex-none items-center justify-center overflow-hidden w-7 h-7 [margin-block:-4px_0] rounded-full
     bg-accent text-muted-foreground`,
  portraitImage: 'block w-full h-full rounded-full  object-cover',
  skeletonBar: 'rounded-sm bg-accent',
  skeletonName: 'w-24 h-3.5 my-1',
  skeletonContact: 'w-[132px] h-3 my-[3px]',
  progressHint: 'm-0 text-muted-foreground text-xs leading-4.5',
  selectedFile: 'ling-import-sessions-selected-file',
}

export default styles
