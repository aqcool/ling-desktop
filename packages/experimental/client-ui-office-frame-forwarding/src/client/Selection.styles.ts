/** Tailwind utilities for Selection. */
const styles = {
  input: 'absolute z-2 w-0.5 min-h-4.5 resize-none p-0 opacity-1 text-transparent pointer-events-none',
  selectionLayer: 'absolute inset-0 overflow-hidden pointer-events-none z-2',
  selection: 'absolute z-2 [background:var(--accent)] pointer-events-none',
  selectionOutline: 'absolute box-border [border:1px_solid_var(--primary)]',
}

export default styles
