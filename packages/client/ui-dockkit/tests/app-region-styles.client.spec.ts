import { expect, it } from 'vitest'
import styles from '../src/client/components/dockkit.styles.ts'

it('keeps restored and fullscreen floats below the Windows caption', () => {
  expect(styles.float.split(/\s+/)).toEqual(expect.arrayContaining([
    '[html[data-windows-titlebar]_&]:[--dsh-dockkit-float-top:calc(var(--dsh-windows-titlebar-height)_+_20px)]',
    '[html[data-windows-titlebar][data-fullscreen]_&]:[--dsh-dockkit-float-top:20px]',
  ]))
})

it('clamps floats to the viewport', () => {
  expect(styles.float.split(/\s+/)).toEqual(expect.arrayContaining([
    '[left:max(0px,min(var(--dsh-dockkit-float-x),100vw_-_var(--dsh-dockkit-float-width)))]',
    '[top:max(var(--dsh-dockkit-float-top,0px),min(var(--dsh-dockkit-float-y),100dvh_-_var(--dsh-dockkit-float-height)))]',
    '[width:min(var(--dsh-dockkit-float-width),100vw)]',
    '[height:min(var(--dsh-dockkit-float-height),100dvh_-_var(--dsh-dockkit-float-top,0px))]',
  ]))
})

it('subtracts only interactive dock areas from the macOS window drag region', () => {
  const regions = Object.entries(styles).filter(([, classes]) => classes.includes('-webkit-app-region'))
  expect(regions.map(([part]) => part).sort()).toEqual(['divider', 'float', 'pane', 'stripChrome'])
  for (const [, classes] of regions) {
    expect(classes).toContain("[:where(html[data-platform='darwin'])_&]:[-webkit-app-region:no-drag]")
    expect(classes).not.toContain('[-webkit-app-region:drag]')
  }
})
