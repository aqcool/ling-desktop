/** Tailwind utilities for WorktreeNameDialog. */
const styles = {
  form: 'flex flex-col gap-1.5 min-w-0',
  label: 'text-muted-foreground text-sm leading-5',
  field: `ling-worktree-name-dialog-field box-border w-full [&_input]:[font-family:var(--font-mono)]
    [&_input]:text-sm [@media(pointer:coarse)]:[&_input]:text-base`,
  invalid: `[.ling-worktree-name-dialog-field&]:[border-color:var(--destructive)]
    [.ling-worktree-name-dialog-field&:focus-within]:[border-color:var(--destructive)]`,
  message: 'min-h-9 m-0 text-muted-foreground text-xs leading-4.5 wrap-anywhere',
  error: 'text-destructive',
  auto: 'mr-auto',
}

export default styles
