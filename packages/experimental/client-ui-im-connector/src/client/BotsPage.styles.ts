/** Tailwind utilities for BotsPage. */
const styles = {
  page: 'flex w-full h-full min-w-0 min-h-0 overflow-hidden text-foreground bg-background text-sm leading-[1.6]',
  pageScroll: `flex-1 min-w-0 min-h-0 overflow-auto [scrollbar-gutter:stable] 
    `,
  pageContent: 'max-w-[960px] mx-auto my-0 [padding:0_clamp(24px,4vw,48px)_48px] [@media(max-width:767px)]:px-5',
  pageHeading: `flex flex-wrap items-start justify-between gap-4 pt-7 mb-8
    [[data-platform='darwin']_&]:[padding-top:calc(28px_+_var(--dsh-frame-top-clearance,0px))]`,
  headingText: 'min-w-0 max-w-full [&_h1]:m-0 [&_h1]:text-xl [&_h1]:leading-7 [&_h1]:font-medium',
  intro: 'mx-0 mt-1 mb-0 text-sm leading-5 text-muted-foreground',
  headerAction: 'h-8 px-3 py-0',
  notice: `flex items-center flex-wrap gap-[9px] mx-0 mt-0 mb-5 px-3.5 py-3 rounded-lg
    [background:var(--sidebar)] text-muted-foreground text-xs leading-5 [&_p]:flex-1
    [&_p]:min-w-0 [&_p]:m-0`,
  cards: 'flex flex-col gap-0.5 m-0 p-0 [list-style:none]',
  card: `relative min-w-0 [margin:0_-8px] rounded-xl
    active:[background:var(--secondary)] hover:bg-accent`,
  cardHead: 'flex items-center gap-3.5 p-2',
  cardIcon: `inline-flex flex-none items-center justify-center w-12 h-12 [border:1px_solid_var(--input)]
    rounded-lg text-muted-foreground overflow-hidden`,
  avatar: 'block w-full h-full object-cover',
  cardMain: 'flex flex-1 flex-col gap-1 min-w-0',
  titleRow: 'flex flex-wrap items-center gap-2 min-w-0',
  cardOpen: `max-w-full p-0 overflow-hidden text-left text-ellipsis whitespace-nowrap [&::after]:content-['']
    [&::after]:absolute [&::after]:inset-0 [&::after]:rounded-xl
    [&:focus-visible::after]:[outline:3px_solid_var(--ring,var(--primary))]
    [&:focus-visible::after]:outline-offset-2`,
  statusTag: 'h-4.5 px-[7px] py-0 text-xs leading-[1]',
  cardDesc: `flex items-center min-w-0 overflow-hidden text-sm leading-4.5
    text-muted-foreground whitespace-nowrap`,
  state: 'inline-flex flex-none items-center gap-1.5',
  metadata: 'min-w-0 overflow-hidden text-ellipsis [&::before]:[content:"·"] [&::before]:px-1.5 [&::before]:py-0',
  reason: 'm-0 text-xs leading-4.5 text-destructive wrap-anywhere',
  cardEnd: 'relative z-1 inline-flex flex-none items-center gap-3',
  moreButton: 'w-7 h-7 p-0 text-muted-foreground [&[aria-expanded=\'true\']]:bg-accent',
  skeletonFill: 'bg-accent',
  skeletonText: 'flex items-center h-[1lh]',
  skeletonBar: 'w-full h-3 rounded-sm',
  skeletonTitle: '[width:min(144px,60%)]',
  skeletonDescription: '[width:min(280px,85%)]',
  skeletonIcon: '[border-color:transparent]',
  skeletonActions: 'w-19 h-5',
  empty: `flex items-center flex-col px-5 py-12 text-center text-muted-foreground text-sm
    [&_h2]:m-0 [&_p]:m-0 [&_h2]:mb-1 [&_h2]:text-muted-foreground [&_h2]:text-sm
    [&_h2]:leading-[1.6] [&_h2]:font-normal [&_p]:max-w-[360px] [&_p]:text-sm [&_p]:leading-5
    [&_p]:text-muted-foreground`,
  emptyGlyph: 'mb-3 text-muted-foreground',
  emptyAction: 'mt-4',
  summary: 'flex flex-col gap-3',
  summaryHead: 'flex items-baseline gap-2.5 [&_h4]:m-0 [&_h4]:text-sm [&_h4]:leading-5 [&_h4]:font-medium',
  summaryCount: 'text-xs leading-4.5 text-muted-foreground',
  summaryRow: `flex flex-wrap items-center justify-between [gap:8px_16px] [&_p]:m-0 [&_p]:text-sm [&_p]:leading-5
    [&_p]:text-muted-foreground`,
  summaryAction: '[--dsh-button-outline-color:var(--border)]',
}

export default styles
