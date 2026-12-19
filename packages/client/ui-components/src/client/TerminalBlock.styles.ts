/** Tailwind utilities for TerminalBlock. */
const styles = {
  block: `ling-terminal-block-block [--dsl-terminal-radius:var(--radius-lg)] [--dsl-terminal-line-height:22px]
    [--dsl-terminal-font:400_var(--dsh-code-font-size,_12px)_/_1.5_var(--dsh-font-family-code,_var(--font-mono))] [--dsl-terminal-gutter:30px] relative mx-0 my-4
    [padding-left:var(--dsl-terminal-gutter)] text-foreground [background:var(--muted)]
    [border-radius:var(--dsl-terminal-radius)] overflow-hidden`,
  header: `flex items-start gap-3 [margin-left:calc(-1_*_var(--dsl-terminal-gutter))]
    [padding:9px_14px_9px_var(--dsl-terminal-gutter)] [border-top-left-radius:var(--dsl-terminal-radius)]
    [border-top-right-radius:var(--dsl-terminal-radius)] max-h-[150px] overflow-y-auto
    [&::-webkit-scrollbar-thumb]:[border:2px_solid_transparent]
    [&::-webkit-scrollbar-thumb]:[background-clip:padding-box]
    [&::-webkit-scrollbar-thumb]:rounded-sm [&::-webkit-scrollbar-track]:m-1.5
    [.ling-terminal-block-block[data-body]_&]:[border-bottom:1px_solid_var(--border)]`,
  prompt: 'flex flex-col min-w-0 flex-1 [font:var(--dsl-terminal-font)]',
  promptLine: 'relative flex items-baseline gap-2 min-w-0 [line-height:var(--dsl-terminal-line-height)]',
  runState: `absolute [left:calc(-1_*_var(--dsl-terminal-gutter)_+_8px)] [top:calc(var(--dsl-terminal-line-height)_/_2)]
    [transform:translateY(-50%)]`,
  runStateLabel: 'absolute w-px h-px overflow-hidden [clip-path:inset(50%)] whitespace-nowrap',
  cwd: 'flex-none text-muted-foreground',
  command: '[--dsl-command-whitespace:var(--dsl-terminal-command-whitespace,pre)] text-foreground',
  status: 'flex-none sticky top-0 [height:var(--dsl-terminal-line-height)] text-destructive',
  copyButton: 'flex-none sticky top-0 p-0 m-0 [line-height:var(--dsl-terminal-line-height)]',
  output: `[max-height:var(--dsl-terminal-output-max-height,none)] pl-0 pr-3.5 py-3 [font:var(--dsl-terminal-font)]
    overflow-x-auto overflow-y-auto [&::-webkit-scrollbar-thumb]:[border:2px_solid_transparent]
    [&::-webkit-scrollbar-thumb]:[background-clip:padding-box]
    [&::-webkit-scrollbar-thumb]:rounded-sm [&::-webkit-scrollbar-track]:m-1.5`,
  line: `[min-height:var(--dsl-terminal-line-height)] [white-space:var(--dsl-terminal-line-whitespace,pre)]
    wrap-anywhere`,
  expand: 'block w-full p-0 [background-color:transparent] text-muted-foreground text-left',
  empty: 'pl-0 pr-3.5 py-3 [font:var(--dsl-terminal-font)] text-muted-foreground',
}

export default styles
