/** Tailwind utilities for terminal. */
const styles = {
  root: 'flex flex-1 flex-col box-border h-full min-h-0 pt-2 text-foreground text-sm',
  screen: `flex-1 min-h-0 min-w-0 overflow-hidden p-2 text-foreground bg-background isolate [&_.xterm]:h-full
    [&_.xterm-viewport]:bg-background [&_.xterm-cursor]:opacity-100
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-block]:bg-[color:var(--terminal-cursor)]
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-block]:text-[color:var(--terminal-cursor-accent)]
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-block:not(.xterm-cursor-blink)]:bg-[color:var(--terminal-cursor)]!
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-block:not(.xterm-cursor-blink)]:text-[color:var(--terminal-cursor-accent)]!
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-outline]:[outline-color:var(--terminal-cursor)]
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-bar]:[box-shadow:1px_0_0_var(--terminal-cursor)_inset]
    [&_.xterm_.xterm-rows_.xterm-cursor.xterm-cursor-underline]:[border-bottom-color:var(--terminal-cursor)]`,
  status: 'flex flex-wrap items-center gap-2 px-3 py-[5px] [background:var(--popover)]',
  handBack: 'ling-terminal-hand-back relative z-1 flex-none h-0',
  handBackAction: `[.ling-terminal-hand-back_&]:absolute [.ling-terminal-hand-back_&]:top-1.5
    [.ling-terminal-hand-back_&]:right-3.5`,
  error: 'm-0 px-3 py-2.5 wrap-anywhere text-foreground [background:var(--popover)]',
  empty: 'flex flex-1 flex-col items-center justify-center gap-4 min-h-0 p-6 overflow-auto text-center',
  emptyMessage: 'max-w-[28ch] m-0 leading-[1.6] wrap-anywhere',
  actionIcon: 'flex',
}

export default styles
