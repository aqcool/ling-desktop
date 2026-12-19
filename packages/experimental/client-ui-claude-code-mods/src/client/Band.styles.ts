/** Tailwind utilities for Band. */
const styles = {
  band: `flex flex-col gap-0.5 px-2.5 py-1.5 rounded-md [background:var(--background,transparent)]
    text-foreground [font-family:var(--font-mono,ui-monospace,SFMono-Regular,Menlo,monospace)] text-xs
    leading-4.5 whitespace-pre-wrap [&_[data-color='yellow']]:text-amber-500
    [&_[data-color='red']]:text-destructive
    [&_[data-color='green']]:text-green-500
    [&_[data-color='cyan']]:text-primary
    [&_[data-color='blue']]:text-primary
    [&_[data-color='magenta']]:text-primary
    [&_[data-color='gray']]:text-muted-foreground [&_[data-color='white']]:text-foreground
    [&_[data-color='black']]:text-foreground`,
  box: `flex min-w-0 data-[direction=row]:flex-row data-[direction=row]:flex-wrap data-[direction=row]:items-center
    data-[direction=column]:flex-col data-[border]:[border:1px_solid_var(--border)]
    data-[border]:rounded-sm
    [&[data-border][data-color='yellow']]:[border-color:var(--color-amber-500)]
    [&[data-border][data-color='red']]:[border-color:var(--destructive)]
    [&[data-border][data-color='green']]:[border-color:var(--color-green-500)]
    [&[data-border][data-color='cyan']]:[border-color:var(--primary)]
    [&[data-border][data-color='blue']]:[border-color:var(--primary)]
    [&[data-border][data-color='magenta']]:[border-color:var(--primary)]`,
  text: `inline data-[bold]:font-semibold data-[dim]:text-muted-foreground data-[italic]:italic
    data-[underline]:underline`,
  button: 'inline-flex items-center gap-1 mx-0.5 my-0 px-2 py-px disabled:cursor-default disabled:opacity-60',
  hotkey: 'text-muted-foreground text-xs',
  notice: 'text-destructive text-xs',
}

export default styles
