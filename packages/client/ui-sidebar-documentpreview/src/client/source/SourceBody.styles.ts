/** Tailwind utilities for SourceBody. */
const styles = {
  renderer: 'flex flex-auto flex-col w-full h-full min-w-0 min-h-0 overflow-hidden [white-space:normal]',
  toolbar: 'flex h-9 shrink-0 items-center justify-between gap-2 px-3 text-xs font-normal font-sans',
  language: 'min-w-0 truncate text-muted-foreground font-mono',
  actions: 'flex flex-none gap-1',
  action: 'size-7 shrink-0 p-0 focus-visible:-outline-offset-1',
  notice: 'm-0 px-4 pt-0 pb-2 text-muted-foreground text-xs font-normal font-sans',
  editor: `flex-auto min-w-0 min-h-0 [&_.cm-editor]:h-full [&_.cm-editor]:text-foreground [&_.cm-editor]:bg-transparent
    [&_.cm-editor]:text-[length:var(--dsh-code-font-size,var(--text-xs))] [&_.cm-editor]:leading-normal [&_.cm-editor]:font-mono [&_.cm-editor]:font-normal
    [&_.cm-cursor]:[border-left-color:var(--foreground)] [&_.cm-scroller]:overflow-auto
    [&_.cm-scroller]:[font:inherit] [&_.cm-content]:px-0 [&_.cm-content]:py-3 [&_.cm-line]:pl-2 [&_.cm-line]:pr-4
    [&_.cm-line]:py-0 [&_.cm-gutters]:border-0 [&_.cm-gutters]:bg-background
    [&_.cm-gutters]:text-muted-foreground [&_.cm-lineNumbers_.cm-gutterElement]:pl-4
    [&_.cm-lineNumbers_.cm-gutterElement]:pr-2 [&_.cm-lineNumbers_.cm-gutterElement]:py-0
    [&_.cm-selectionBackground]:[background:var(--accent)]
    [&_.cm-editor.cm-focused>.cm-scroller>.cm-selectionLayer_.cm-selectionBackground]:[background:var(--accent)]
    [&_.cm-content::selection]:[background:var(--accent)]
    [&_.cm-content_::selection]:[background:var(--accent)]
    [&_.cm-searchMatch]:[background:var(--accent)]
    [&_.cm-searchMatch-selected]:[outline:1px_solid_var(--primary)]
    [&_.cm-panels-top]:absolute [&_.cm-panels-top]:top-2 [&_.cm-panels-top]:right-4 [&_.cm-panels-top]:left-auto
    [&_.cm-panels-top]:[width:min(400px,calc(100%_-_32px))] [&_.cm-panels-top]:overflow-hidden
    [&_.cm-panels-top]:text-foreground [&_.cm-panels-top]:[background:var(--background)]
    [&_.cm-panels-top]:border-0 [&_.cm-panels-top]:rounded-lg
    [&_.cm-panels-top]:shadow-md [&_.cm-panel.cm-search]:flex
    [&_.cm-panel.cm-search]:items-center [&_.cm-panel.cm-search]:flex-wrap [&_.cm-panel.cm-search]:gap-2
    [&_.cm-panel.cm-search]:px-4 [&_.cm-panel.cm-search]:py-2
    [&_.cm-panel.cm-search]:text-xs [&_.cm-panel.cm-search]:font-normal [&_.cm-panel.cm-search]:font-sans
    [&_.cm-panel.cm-search_:is(input,button,label)]:m-0
    [&_.cm-panel.cm-search_:is(input,button,label)]:[font:inherit] [&_.cm-panel.cm-search_label]:inline-flex
    [&_.cm-panel.cm-search_label]:items-center [&_.cm-panel.cm-search_label]:gap-1
    [&_.cm-panel.cm-search_label]:[white-space:normal] [&_.cm-panel.cm-search_input[type='checkbox']]:m-0
    [&_.cm-panel.cm-search_input[type='checkbox']]:[accent-color:var(--primary)]
    [&_.cm-panel.cm-search_input[name='search']]:[flex:1_1_100%] [&_.cm-panel.cm-search_input[name='search']]:w-0
    [&_.cm-panel.cm-search_input[name='search']]:min-w-0 [&_.cm-panel.cm-search_input[name='search']]:px-2
    [&_.cm-panel.cm-search_input[name='search']]:py-1 [&_.cm-panel.cm-search_input[name='search']]:text-inherit
    [&_.cm-panel.cm-search_input[name='search']]:bg-transparent
    [&_.cm-panel.cm-search_input[name='search']]:[border:1px_solid_var(--border)]
    [&_.cm-panel.cm-search_input[name='search']]:rounded-sm
    [@media(pointer:coarse)]:[&_.cm-panel.cm-search_input[name='search']]:text-base
    [&_.cm-panel.cm-search_button]:min-h-6 [&_.cm-panel.cm-search_button]:px-1.5
    [&_.cm-panel.cm-search_button]:py-0.5 [&_.cm-panel.cm-search_button]:text-muted-foreground
    [&_.cm-panel.cm-search_button]:bg-transparent [&_.cm-panel.cm-search_button]:border-0
    [&_.cm-panel.cm-search_button]:rounded-sm
    [&_.cm-panel.cm-search_button]:cursor-pointer [&_.cm-panel.cm-search_button[name='close']]:static
    [&_.cm-panel.cm-search_button[name='close']]:ml-auto [&_.cm-panel.cm-search_button[name='close']]:w-6
    [&_.cm-panel.cm-search_button[name='close']]:text-lg [&_.cm-editor.cm-focused]:outline-none
    [&_.cm-editor:has(.cm-content:focus-visible)]:[outline:1px_solid_var(--ring,var(--primary))]
    [&_.cm-editor:has(.cm-content:focus-visible)]:[outline-offset:-1px]
    [&_.cm-search_:is(input,button):focus-visible]:[outline:1px_solid_var(--ring,var(--primary))]
    [&_.cm-search_:is(input,button):focus-visible]:[outline-offset:-1px]
    [@media(hover:hover)]:[&_.cm-panel.cm-search_button:hover]:bg-accent
    [&_.tok-keyword]:text-[color:var(--shiki-token-keyword)]
    [&_.tok-comment]:text-[color:var(--shiki-token-comment)] [&_.tok-string]:text-[color:var(--shiki-token-string)]
    [&_.tok-string2]:text-[color:var(--shiki-token-string)]
    [&_.tok-number]:text-[color:var(--shiki-token-constant)] [&_.tok-bool]:text-[color:var(--shiki-token-constant)]
    [&_.tok-atom]:text-[color:var(--shiki-token-constant)]
    [&_.tok-typeName]:text-[color:var(--shiki-token-constant)]
    [&_.tok-className]:text-[color:var(--shiki-token-constant)]
    [&_.tok-punctuation]:text-[color:var(--shiki-token-punctuation)]
    [&_.tok-operator]:text-[color:var(--shiki-token-punctuation)]
    [&_.tok-link]:text-[color:var(--shiki-token-link)] [&_.tok-function]:text-[color:var(--shiki-token-function)]
    [&_[data-textpreview-mark]]:[animation:ling-reveal-line_2s_ease-in_forwards]`,
}

export default styles
