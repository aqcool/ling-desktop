/** Tailwind utilities for CordisDefineRow. */
const styles = {
  card: 'ling-cordis-define-row-card flex flex-col',
  title: `[.ling-cordis-define-row-card_&]:text-primary flex-none text-sm
    font-medium leading-6
    [.ling-cordis-define-row-card[data-terminal]_&]:text-muted-foreground`,
  chevron: '[.ling-cordis-define-row-card_&]:text-primary',
  row: 'gap-0',
  separator: `flex-none w-0.5 h-0.5 rounded-xs mx-2 my-0 [background:var(--primary)]
    [.ling-cordis-define-row-card[data-terminal]_&]:[background:var(--muted-foreground)]`,
  name: `flex-none max-w-[40%] overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-6
    text-muted-foreground
    [.ling-cordis-define-row-card[data-terminal]_&]:text-muted-foreground`,
  purpose: `flex-auto min-w-0 ml-2 overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-6
    text-muted-foreground
    [.ling-cordis-define-row-card[data-terminal]_&]:text-muted-foreground`,
  errorSummary: 'flex-auto min-w-0 overflow-hidden text-ellipsis whitespace-nowrap text-sm leading-6 text-destructive',
  requestError: `flex-none max-w-[40%] overflow-hidden ml-2 text-ellipsis whitespace-nowrap text-xs leading-6
    text-destructive`,
  readout: 'inline-flex flex-none items-center ml-2',
  panelHint: 'ml-1 mr-0 mt-1 mb-0.5 text-xs leading-4 text-muted-foreground',
  statusLabel: `text-xs leading-6 text-muted-foreground
    [.ling-cordis-define-row-card[data-terminal]_&]:text-muted-foreground`,
  approvalPrompt: `flex-none max-w-[40%] overflow-hidden ml-2 text-ellipsis whitespace-nowrap text-xs leading-6
    text-muted-foreground`,
  notice: `flex-none max-w-[40%] overflow-hidden ml-2 text-ellipsis whitespace-nowrap text-xs leading-6
    text-muted-foreground`,
  switch: 'h-5.5 px-2 py-0 text-xs',
  bodyWrap: 'flex flex-col',
  sourceCard: 'flex flex-col ml-1 mr-0 my-1',
  sourcePanel: 'max-h-[260px] overflow-auto',
  sourceCode: 'm-0',
  codeSection: 'flex flex-col max-h-[260px] ml-1 mr-0 my-1 overflow-auto',
  sectionLabel: `flex-none px-0 py-0.5 text-xs font-medium leading-4 text-muted-foreground
    uppercase [letter-spacing:0.04em]`,
  output: `m-0 px-2.5 py-2 [border:1px_solid_var(--border)] rounded-md
    [background:var(--muted)] whitespace-pre-wrap wrap-anywhere
    text-[length:var(--dsh-code-font-size,var(--text-xs))] leading-normal font-mono font-normal text-muted-foreground data-[error]:text-destructive`,
  visuallyHidden: 'absolute w-px h-px overflow-hidden [clip:rect(0_0_0_0)] whitespace-nowrap',
}

export default styles
