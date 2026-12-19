/** Tailwind utilities for FileTreePane. */
const styles = {
  pane: `ling-file-tree-pane-pane hidden relative flex-none min-w-0 min-h-0 box-border
    [border-inline-start:1px_solid_var(--input)] [&[hidden]]:hidden data-[position=left]:[order:-1]
    data-[position=left]:[border-inline-start:0]
    data-[position=left]:[border-inline-end:1px_solid_var(--input)]`,
  navigation: 'h-full min-w-0 overflow-y-auto',
  resize: `absolute [inset-block:0] [inset-inline-start:-4px] w-2 z-2 cursor-col-resize touch-none select-none
    [&::after]:content-[''] [&::after]:absolute [&::after]:[inset-block:0] [&::after]:[inset-inline-start:3px]
    [&::after]:w-0.5 [.ling-file-tree-pane-pane[data-position='left']_&]:[inset-inline-start:auto]
    [.ling-file-tree-pane-pane[data-position='left']_&]:[inset-inline-end:-4px]
    [&:focus-visible::after]:[background:var(--primary)]
    [@media(hover:hover)]:[&:hover::after]:[background:var(--primary)]`,
}

export default styles
