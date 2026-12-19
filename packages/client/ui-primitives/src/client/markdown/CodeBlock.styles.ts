/** Tailwind utilities for CodeBlock. */
const styles = {
  block: `[--dsl-code-block-banner-background-color:var(--muted)]
    [--dsl-code-block-border-radius:var(--radius-lg)]
    [--dsl-code-block-banner-font:11px/18px_var(--font-sans)]
    [--dsl-code-block-content-font:400_var(--dsh-code-font-size,_12px)_/_1.5_var(--dsh-font-family-code,_var(--font-mono))]
    [--dsl-code-block-background:var(--muted)] relative mx-0 my-4 text-foreground
    [background:var(--dsl-code-block-background)] [border-radius:var(--dsl-code-block-border-radius)]
    [&:not(:last-child)]:mb-[11px] [&_:where(pre)]:[font:var(--dsl-code-block-content-font)] [&_:where(pre)]:p-4
    [&_:where(pre)]:m-0! [&_:where(pre)]:overflow-x-auto [&_:where(pre)]:whitespace-pre-wrap
    [&_:where(pre)]:break-all [&_:where(pre)]:[background:var(--dsl-code-block-background)]
    [&_:where(pre)]:[border-bottom-left-radius:var(--dsl-code-block-border-radius)]
    [&_:where(pre)]:[border-bottom-right-radius:var(--dsl-code-block-border-radius)]
    [&_:where(pre.ling-code-block-shiki)]:[background:var(--dsl-code-block-background)]!
    [&_:where(pre)_code]:[font:inherit] [&_:where(pre)_code]:[background:none] [&_:where(pre)_code]:p-0
    data-[code-wrap=false]:[--dsl-code-block-line-white-space:pre]
    [&[data-code-wrap='false']_:where(pre)]:whitespace-pre
    [&[data-code-wrap='false']_:where(pre)]:[overflow-wrap:normal]`,
  bannerWrap: `sticky top-0 z-6 bg-background
    [border-top-left-radius:var(--dsl-code-block-border-radius)]
    [border-top-right-radius:var(--dsl-code-block-border-radius)]`,
  banner: `[background:var(--dsl-code-block-banner-background-color)] px-3.5 py-[9px] flex justify-between items-center
    gap-3 [font:var(--dsl-code-block-banner-font)] [border-top-left-radius:var(--dsl-code-block-border-radius)]
    [border-top-right-radius:var(--dsl-code-block-border-radius)]`,
  infostring: `text-foreground [font-family:var(--font-mono)] text-xs leading-4.5 min-w-0 overflow-hidden
    text-ellipsis whitespace-nowrap`,
  action: 'flex items-center shrink-0',
  copyButton: '[background-color:rgb(255_255_255_/_0)] p-0 m-0',
  content: 'contents',
  plain: 'text-foreground',
  card: `[&_:where(pre)]:px-5.5 [&_:where(pre)]:pt-1.5 [&_:where(pre)]:pb-5 [&_:where(pre)]:[word-break:normal]
    [&_:where(pre)]:wrap-anywhere`,
  numbered: `ling-code-block-numbered [&_:where(pre)_code]:block [&_:where(pre)_code]:[counter-reset:source-line]
    [&_:where(pre)_code]:[white-space:normal] [&_:where(pre)_code>.line]:relative [&_:where(pre)_code>.line]:block
    [&_:where(pre)_code>.line]:min-h-[1lh]
    [&_:where(pre)_code>.line]:[padding-inline-start:calc(var(--dsl-code-block-line-number-width)_+_12px)]
    [&_:where(pre)_code>.line]:[counter-increment:source-line]
    [&_:where(pre)_code>.line]:[white-space:var(--dsl-code-block-line-white-space,pre-wrap)]
    [&_:where(pre)_code>.line::before]:absolute [&_:where(pre)_code>.line::before]:[inset-inline-start:0]
    [&_:where(pre)_code>.line::before]:[width:var(--dsl-code-block-line-number-width)]
    [&_:where(pre)_code>.line::before]:text-muted-foreground
    [&_:where(pre)_code>.line::before]:text-end [&_:where(pre)_code>.line::before]:[content:counter(source-line)]
    [&_:where(pre)_code>.line::before]:select-none`,
  diffFence: 'ling-code-block-diff-fence [&_:where(pre)]:px-0 [&_:where(pre)]:pt-2 [&_:where(pre)]:pb-4',
  diffLine: `inline-block w-full [.ling-code-block-numbered_&]:block [.ling-code-block-numbered_&]:w-auto
    [.ling-code-block-diff-fence_&]:px-4 [.ling-code-block-diff-fence_&]:py-0
    [.ling-code-block-diff-fence_&]:box-border [.ling-code-block-diff-fence[data-code-wrap='false']_&]:w-max
    [.ling-code-block-diff-fence[data-code-wrap='false']_&]:min-w-full`,
  diffAdd: `ling-code-block-diff-add [background:color-mix(in_oklab,_var(--color-green-500)_10%,_transparent)]
    [box-shadow:inset_3px_0_0_var(--color-green-500)]`,
  diffDel: `ling-code-block-diff-del [background:color-mix(in_oklab,_var(--destructive)_10%,_transparent)]
    [box-shadow:inset_3px_0_0_var(--destructive)]`,
  diffMarker: `me-[1ch] [.ling-code-block-diff-add_&]:text-green-500
    [.ling-code-block-diff-del_&]:text-destructive`,
  diffContext: 'text-muted-foreground',
  diffHunk: 'text-muted-foreground',
  diffMeta: 'text-muted-foreground',
  shiki: 'ling-code-block-shiki',
}

export default styles
