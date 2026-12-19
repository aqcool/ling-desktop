import { expect, it } from 'vitest'
import styles from '../src/client/shell/SidebarRight.styles.ts'

it('slides the mounted dock from its closed position and respects reduced motion', () => {
  expect(styles.panel.split(/\s+/)).toEqual(expect.arrayContaining([
    '[width:var(--dsh-sidebar-right-panel-width)]',
    '[&:not([data-sidebar-right-open])]:[--dsh-sidebar-width:var(--dsh-sidebar-right-panel-width)]',
    'motion-safe:data-[sidebar-right-opening]:[--dsh-sidebar-width:var(--dsh-sidebar-right-panel-width)]',
    "starting:[&[data-sidebar-right-opening]_[data-dockkit-host='dock']]:[transform:translateX(var(--dsh-sidebar-width))]",
    'starting:[&[data-sidebar-right-opening]_[data-dockkit-empty]]:[transform:translateX(var(--dsh-sidebar-width))]',
    'starting:[&[data-sidebar-right-opening]_[data-dockkit-divider]]:[transform:translateX(var(--dsh-sidebar-width))]',
    "motion-reduce:[&_[data-dockkit-host='dock']]:transition-none",
    'motion-reduce:[&_[data-dockkit-empty]]:transition-none',
    'motion-reduce:[&_[data-dockkit-divider]]:transition-none',
    "motion-reduce:[&[data-sidebar-right-open]_[data-dockkit-host='dock']]:transition-none",
    'motion-reduce:[&[data-sidebar-right-open]_[data-dockkit-empty]]:transition-none',
    'motion-reduce:[&[data-sidebar-right-open]_[data-dockkit-divider]]:transition-none',
  ]))
  expect(styles.panel.match(/--dsh-sidebar-width:/g)).toHaveLength(2)
})

it('places the reveal glow above sticky contents while retaining the floating surface shadow', () => {
  expect(styles.panel.split(/\s+/)).toEqual(expect.arrayContaining([
    '[&_[data-dockkit-pane][data-sidebar-right-flash]]:relative',
    "[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:content-['']",
    '[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:absolute',
    '[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:inset-0',
    '[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:z-7',
    '[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:pointer-events-none',
    '[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:[--sidebar-right-flash-from:inset_0_0_0_1px_var(--sidebar-right-flash-ring),inset_0_2px_4px_0_var(--sidebar-right-flash-near),inset_0_0_10px_0_var(--sidebar-right-flash-far)]',
    '[&_[data-dockkit-pane][data-sidebar-right-flash]::after]:[--sidebar-right-flash-to:inset_0_0_0_1px_transparent,inset_0_2px_4px_0_transparent,inset_0_0_10px_0_transparent]',
    '[&_[data-dockkit-float][data-sidebar-right-flash]]:[--sidebar-right-flash-from:var(--dsw-elevation-prominent),0_0_0_1px_var(--sidebar-right-flash-ring),0_2px_4px_0_var(--sidebar-right-flash-near),0_0_10px_0_var(--sidebar-right-flash-far)]',
    '[&_[data-dockkit-float][data-sidebar-right-flash]]:[--sidebar-right-flash-to:var(--dsw-elevation-prominent),0_0_0_1px_transparent,0_2px_4px_0_transparent,0_0_10px_0_transparent]',
  ]))
})
