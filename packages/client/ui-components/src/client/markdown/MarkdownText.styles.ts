/** Tailwind utilities for MarkdownText. */
const styles = {
  markdown: `ling-markdown-text-markdown min-w-0 wrap-anywhere text-[length:var(--dsh-content-font-size,var(--text-sm))] font-normal font-sans text-foreground
    [--dsl-markdown-image-half-gap:8px] [--dsl-markdown-paragraph-gap:16px] [&_strong]:font-semibold
    [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:font-sans [&_h1]:mx-0 [&_h1]:mt-8 [&_h1]:mb-4
    [&_h2]:text-xl [&_h2]:font-semibold [&_h2]:font-sans [&_h2]:mx-0 [&_h2]:mt-8 [&_h2]:mb-4
    [&_h3]:text-lg [&_h3]:font-semibold [&_h3]:font-sans [&_h3]:mx-0 [&_h3]:mt-8 [&_h3]:mb-4
    [&_h4]:text-base [&_h4]:font-semibold [&_h4]:font-sans [&_h4]:mx-0 [&_h4]:my-4
    [&_:where(h5,h6)]:text-sm [&_:where(h5,h6)]:font-semibold [&_:where(h5,h6)]:font-sans [&_:where(h5,h6)]:mx-0 [&_:where(h5,h6)]:my-4
    [&_:where(h1,h2,h3,h4,h5,h6)_strong]:[font-weight:inherit] [&_p]:mx-0 [&_p]:my-4
    [&_:where(h4,h5,h6)+:where(ul,ol)]:mt-2 [&_:where(h4):has(+:where(ul,ol))]:mb-2
    [&_:where(h5):has(+:where(ul,ol))]:mb-2 [&_:where(h6):has(+:where(ul,ol))]:mb-2
    [&_a]:text-primary [&_a]:font-medium
    [&_a]:[transition:box-shadow_150ms_var(--ease-in-out)] [&_a]:relative
    [&_a]:no-underline [&_a]:[border-left:3px_solid_rgb(255_255_255_/_0)]
    [&_a]:[border-right:3px_solid_rgb(255_255_255_/_0)] [&_a]:[border-top:2px_solid_rgb(255_255_255_/_0)]
    [&_a]:[border-bottom:2px_solid_rgb(255_255_255_/_0)] [&_a]:[margin-left:-3px] [&_a]:[margin-right:-3px]
    [&_a:focus]:outline-none [&_a:focus]:[text-decoration:underline_dotted_var(--primary)]
    [&_a:focus]:[text-underline-offset:3px] [@media(hover:hover)]:[&_a:hover]:outline-none
    [@media(hover:hover)]:[&_a:hover]:[text-decoration:underline_dotted_var(--primary)]
    [@media(hover:hover)]:[&_a:hover]:[text-underline-offset:3px]
    [&_a:focus-visible]:ring-[3px] [&_a:focus-visible]:ring-ring/50
    [&_:where(ul,ol)]:mx-0 [&_:where(ul,ol)]:my-4 [&_:where(ul,ol)]:pl-4.5 [&_li:not(:first-child)]:mt-1.5
    [&_li>:where(ul,ol)]:mt-1 [&_li::marker]:leading-6 [&_li::marker]:text-muted-foreground
    [&_:where(ul,ol)_ol]:[list-style-position:inside] [&_:where(ul,ol)_ol]:pl-0 [&_:where(ul,ol)_ol_li_p]:inline
    [&_li>p]:mx-0 [&_li>p]:my-2 [&_li>*:first-child]:mt-0
    [&_li>*:last-child:not(.md-code-block,.ling-markdown-text-fence-seat)]:mb-0 [&_hr]:block [&_hr]:border-none
    [&_hr]:h-px [&_hr]:mx-0 [&_hr]:my-8 [&_hr]:[background:var(--border)]
    [&_blockquote]:[border-left:2px_solid_var(--muted-foreground)] [&_blockquote]:mx-0 [&_blockquote]:mt-4
    [&_blockquote]:mb-0 [&_blockquote]:pl-3.5 [&_pre]:mx-0 [&_pre]:my-4
    [&_pre]:[font-family:var(--font-mono)] [&_pre]:overflow-auto [&_:not(pre)>code]:inline-flex
    [&_:not(pre)>code]:items-center [&_:not(pre)>code]:box-border
    [&_:not(pre)>code]:text-[length:var(--dsh-code-font-size,var(--text-xs))] [&_:not(pre)>code]:leading-normal [&_:not(pre)>code]:font-mono [&_:not(pre)>code]:font-normal
    [&_:not(pre)>code]:[font-family:var(--font-mono)] [&_:not(pre)>code]:[font-size:0.875em]!
    [&_:not(pre)>code]:bg-muted
    [&_:not(pre)>code]:[border:1px_solid_var(--border)]
    [&_:not(pre)>code]:rounded-sm [&_:not(pre)>code]:px-[5px] [&_:not(pre)>code]:py-0
    [&_:where(h1,h2,h3,h4,h5,h6)_code]:[font:inherit]
    [&_:where(h1,h2,h3,h4,h5,h6)_code]:[font-family:var(--font-mono)] [&_.katex-display]:max-w-full
    [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_[role=checkbox]]:mr-2
    [&>*:first-child]:mt-0!
    [&_p:first-child]:mt-0! [&>*:last-child]:mb-0! [&_p:last-child]:mb-0!
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))]:[--dsl-markdown-image-margin:var(--dsl-markdown-image-half-gap)]
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))]:[margin-block:calc(-1_*_var(--dsl-markdown-image-half-gap))]
    [&:not(.ling-markdown-text-compact)_li>*]:[--dsl-markdown-paragraph-gap:8px]
    [&:not(.ling-markdown-text-compact)_blockquote>*]:[--dsl-markdown-paragraph-gap:16px]
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):first-child]:[margin-top:calc(-1_*_var(--dsl-markdown-image-half-gap))]!
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):last-child]:[margin-bottom:calc(-1_*_var(--dsl-markdown-image-half-gap))]!
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::before]:content-['']
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::before]:inline-block
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::before]:w-0
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::before]:[height:calc(1lh_+_var(--dsl-markdown-image-half-gap))]
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::after]:content-['']
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::after]:inline-block
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::after]:w-0
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::after]:[height:calc(1lh_+_var(--dsl-markdown-image-half-gap))]
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::before]:align-bottom
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::after]:align-top
    [&:not(.ling-markdown-text-compact)_blockquote:has(+p>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(+p>:not(.ling-markdown-text-image-button)))]:[margin-bottom:var(--dsl-markdown-paragraph-gap)]
    [&:not(.ling-markdown-text-compact)_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):has(+.ling-markdown-text-table-scroll)]:[margin-bottom:calc(var(--dsl-markdown-paragraph-gap)_-_var(--dsl-markdown-image-half-gap))]
    [&:not(.ling-markdown-text-compact)_:is(.ling-markdown-text-fence-seat,.md-code-block)+p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))]:[margin-top:max(calc(-1_*_var(--dsl-markdown-image-half-gap)),calc(var(--dsl-markdown-paragraph-gap)_-_var(--dsl-markdown-image-half-gap)_-_11px))]
    [&_li>p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):has(+:is(ul,ol))]:[margin-bottom:max(calc(-1_*_var(--dsl-markdown-image-half-gap)),calc(var(--dsl-markdown-paragraph-gap)_-_var(--dsl-markdown-image-half-gap)_-_4px))]
    [&_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):has(+p>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(+p>:not(.ling-markdown-text-image-button)))]:[margin-bottom:calc(var(--dsl-markdown-paragraph-gap)_-_var(--dsl-markdown-image-half-gap))]
    [&_blockquote:has(>p:first-child>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>p:first-child>:not(.ling-markdown-text-image-button)))]:pt-px
    [&_li:not(:where(ul,ol)_ol_li):has(>p:first-child>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>p:first-child>:not(.ling-markdown-text-image-button)))]:pt-px
    [&_blockquote:has(>p:last-child>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>p:last-child>:not(.ling-markdown-text-image-button)))]:pb-px
    [&_li:not(:where(ul,ol)_ol_li):has(>p:last-child>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>p:last-child>:not(.ling-markdown-text-image-button)))]:pb-px
    [&_:is(blockquote,li)>p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):first-child]:[margin-top:calc(-1_*_var(--dsl-markdown-image-half-gap)_-_1px)]!
    [&_:is(blockquote,li)>p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button))):last-child]:[margin-bottom:calc(-1_*_var(--dsl-markdown-image-half-gap)_-_1px)]!
    [&_:where(ul,ol)_ol_li_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::before]:[content:none]
    [&_:where(ul,ol)_ol_li_p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))::after]:[content:none]`,
  fileLink: `[.ling-markdown-text-markdown_&]:text-primary
    
    [.ling-markdown-text-markdown_&]:[transition:box-shadow_150ms_var(--ease-in-out)]
    [.ling-markdown-text-markdown_&]:relative [.ling-markdown-text-markdown_&]:no-underline
    [.ling-markdown-text-markdown_&]:[border-left:3px_solid_rgb(255_255_255_/_0)]
    [.ling-markdown-text-markdown_&]:[border-right:3px_solid_rgb(255_255_255_/_0)]
    [.ling-markdown-text-markdown_&]:[border-top:2px_solid_rgb(255_255_255_/_0)]
    [.ling-markdown-text-markdown_&]:[border-bottom:2px_solid_rgb(255_255_255_/_0)]
    [.ling-markdown-text-markdown_&]:[margin-left:-3px] [.ling-markdown-text-markdown_&]:[margin-right:-3px]
    max-w-full [text-align:inherit]`,
  fileMention: `m-0 p-0 text-primary no-underline
    focus:[text-decoration:underline_dotted_var(--primary)] focus:[text-underline-offset:3px]
    hover:[text-decoration:underline_dotted_var(--primary)] hover:[text-underline-offset:3px]
    [.ling-markdown-text-compact_&]:[font-weight:inherit]
    [.ling-markdown-text-compact_&]:[text-decoration:underline_dotted]
    [.ling-markdown-text-compact_&:focus]:[text-decoration-color:currentColor]
    [@media(hover:hover)]:[.ling-markdown-text-compact_&:hover]:[text-decoration-color:currentColor]`,
  linkIcon: `flex-none w-[1.1em] h-[1.1em] [vertical-align:calc(0.5cap_-_0.55em)] [margin-inline:0.25em_0.125em]
    [.ling-markdown-text-markdown_code_&]:ms-0`,
  tableScroll: `ling-markdown-text-table-scroll max-w-full overflow-x-auto [overscroll-behavior-x:contain]
    [&:where(.md-table-wide:focus-visible)]:overflow-x-scroll
    [@media(hover:hover)]:[&:where(.md-table-wide:not(:hover,:focus-visible))]:overflow-x-hidden
    [@media(hover:hover)]:[&:where(.md-table-wide:not(:hover,:focus-visible))]:[padding-bottom:var(--dsh-scrollbar-width,10px)]
    [@media(hover:hover)]:[&:where(.md-table-wide:hover)]:overflow-x-scroll focus-visible:outline-none
    focus-visible:ring-[3px] focus-visible:ring-ring/50
    [&_table]:border-collapse [&_table]:w-max [&_table]:max-w-max [&_th]:text-start [&_th]:px-4 [&_th]:py-2.5
    [&_th]:[border-bottom:1px_solid_var(--input)] [&_th]:[border-top:none]
    [&_th]:text-sm [&_th]:font-medium [&_th]:font-sans [&_th]:max-w-[320px] [&_th]:[max-width:min(30vw,320px)]
    [&_th]:min-w-25 [&_td]:px-4 [&_td]:py-2.5 [&_td]:[border-bottom:1px_solid_var(--border)]
    [&_td]:text-sm [&_td]:font-normal [&_td]:font-sans [&_td]:max-w-[320px] [&_td]:[max-width:min(30vw,320px)]
    [&_td]:min-w-25 [&_th:first-child]:pl-0 [&_td:first-child]:pl-0 [&_td:last-child]:pr-0
    [&_table_code]:text-xs [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:w-full
    [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:max-w-full
    [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:mx-0
    [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:my-1
    [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:pl-0
    [.ling-markdown-text-markdown:not(.ling-markdown-text-compact)_&+p:has(>.ling-markdown-text-image-button~.ling-markdown-text-image-button):not(:has(>:not(.ling-markdown-text-image-button)))]:[margin-top:calc(var(--dsl-markdown-paragraph-gap)_-_var(--dsl-markdown-image-half-gap))]`,
  tableFill: '[&_table]:w-full [&_table]:[max-width:none]',
  imageAlt: 'text-muted-foreground italic',
  image: `block w-auto max-w-full h-auto m-0 rounded-md bg-background object-contain
    [.ling-markdown-text-image-button_&]:[max-width:min(100%,640px)]
    [.ling-markdown-text-image-button_&]:max-h-[360px]`,
  compact: `ling-markdown-text-compact max-w-full [--dsl-markdown-image-half-gap:2px] [--dsl-markdown-paragraph-gap:4px]
    [font-size:max(0.625rem,calc(var(--dsh-content-font-size,var(--text-sm))_-_0.125rem))]
    leading-normal
    text-muted-foreground [&_:is(h1,h2,h3,h4,h5,h6)]:mx-0 [&_:is(h1,h2,h3,h4,h5,h6)]:mt-2
    [&_:is(h1,h2,h3,h4,h5,h6)]:mb-1 [&_:is(h1,h2,h3,h4,h5,h6)]:[font:inherit]
    [&_:is(h1,h2,h3,h4,h5,h6)]:font-semibold [&_:is(h1,h2,h3,h4,h5,h6)]:text-inherit
    [&_:is(p,ul,ol,blockquote)]:mx-0 [&_:is(p,ul,ol,blockquote)]:my-1 [&_li:not(:first-child)]:mt-0.5 [&_li>p]:mx-0
    [&_li>p]:my-1 [&_li::marker]:[line-height:inherit] [&_li::marker]:text-inherit [&_blockquote]:pl-2 [&_hr]:mx-0
    [&_hr]:my-2 [&_a]:[font-weight:inherit] [&_a]:text-inherit [&_a]:[text-decoration:underline_dotted]
    [&_a:focus]:[text-decoration-color:currentColor]
    [@media(hover:hover)]:[&_a:hover]:[text-decoration-color:currentColor] [&_:not(pre)>code]:inline
    [&_:not(pre)>code]:[font:inherit] [&_:not(pre)>code]:[font-family:var(--font-mono)]
    [&_:not(pre)>code]:[font-size:1em]! [&_:not(pre)>code]:rounded-sm
    [&_:not(pre)>code]:px-[3px] [&_:not(pre)>code]:py-0 [&_:not(pre)>code]:[box-decoration-break:clone]
    [.ling-markdown-text-markdown&_.md-code-block]:mx-0 [.ling-markdown-text-markdown&_.md-code-block]:my-1
    [.ling-markdown-text-markdown&_.md-code-block]:text-inherit
    [&_.md-code-block>div:has(>[data-code-block-banner])]:static
    [&_.md-code-block>div:has(>[data-code-block-banner])]:[z-index:auto] [&_pre]:text-inherit!
    [&_pre_:is(code,span)]:text-inherit! [&_:is(th,td)]:px-2 [&_:is(th,td)]:py-1 [&_:is(th,td)]:[font:inherit]
    [&_th]:font-semibold [&_.katex]:[font-size:1em] [&_p:has(.katex)]:overflow-x-auto
    [&_p:has(.katex)]:overflow-y-hidden [&_p:has(.katex)]:pb-px [&_h1:has(.katex)]:overflow-x-auto
    [&_h1:has(.katex)]:overflow-y-hidden [&_h1:has(.katex)]:pb-px [&_h2:has(.katex)]:overflow-x-auto
    [&_h2:has(.katex)]:overflow-y-hidden [&_h2:has(.katex)]:pb-px [&_h3:has(.katex)]:overflow-x-auto
    [&_h3:has(.katex)]:overflow-y-hidden [&_h3:has(.katex)]:pb-px [&_h4:has(.katex)]:overflow-x-auto
    [&_h4:has(.katex)]:overflow-y-hidden [&_h4:has(.katex)]:pb-px [&_h5:has(.katex)]:overflow-x-auto
    [&_h5:has(.katex)]:overflow-y-hidden [&_h5:has(.katex)]:pb-px [&_h6:has(.katex)]:overflow-x-auto
    [&_h6:has(.katex)]:overflow-y-hidden [&_h6:has(.katex)]:pb-px [&_ul:has(.katex)]:overflow-x-auto
    [&_ul:has(.katex)]:overflow-y-hidden [&_ul:has(.katex)]:pb-px [&_ol:has(.katex)]:overflow-x-auto
    [&_ol:has(.katex)]:overflow-y-hidden [&_ol:has(.katex)]:pb-px [&_.katex-display]:mx-0 [&_.katex-display]:my-1`,
  imageButton: `ling-markdown-text-image-button inline-block max-w-full p-0 align-middle cursor-zoom-in
    [.ling-markdown-text-markdown_p>&]:[margin-block:var(--dsl-markdown-image-margin,0px)]
    [.ling-markdown-text-markdown_:where(ul,ol)_ol_li_p>&]:my-0`,
  previewName: 'block mt-2 overflow-hidden text-ellipsis whitespace-nowrap text-muted-foreground text-xs leading-4.5',
  fenceSeat: `ling-markdown-text-fence-seat mx-0 my-4 [&:not(:last-child)]:mb-[11px]
    [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:mx-0
    [.ling-markdown-text-markdown.ling-markdown-text-compact_&]:my-1
    [.ling-markdown-text-markdown_&_:is(.md-code-block,.katex-display)]:my-0`,
}

export default styles
