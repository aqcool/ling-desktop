import { expect, it } from 'vitest'
import styles from '../src/client/AppFrame.styles.ts'

it('keeps the sidebar fill separate without trapping overlay children', () => {
  expect(styles.frame.split(/\s+/)).toEqual(expect.arrayContaining(['[background:var(--dsw-specific-frame-fill)]']))
  expect(styles.sidebarCol.split(/\s+/)).toEqual(expect.arrayContaining([
    '[background:var(--dsw-specific-sidebar-fill)]',
    '[.ling-app-frame-frame[data-sidebar-drawer]_&]:[transform:none]',
  ]))
  expect(styles.sidebarCol.split(/\s+/)).not.toEqual(expect.arrayContaining(['isolate']))
  expect(styles.sidebarCol).not.toMatch(/(?:^| )(?:absolute|fixed|relative|z-|.*::before)/)
})

it('respects reduced motion on the frame and drawer', () => {
  expect(styles.frame.split(/\s+/)).toEqual(expect.arrayContaining(['motion-reduce:data-[animating]:transition-none']))
  expect(styles.sidebarCol.split(/\s+/)).toEqual(expect.arrayContaining([
    'motion-reduce:[.ling-app-frame-frame[data-sidebar-drawer]_&]:transition-none',
    'motion-reduce:[.ling-app-frame-frame[data-sidebar-drawer][data-sidebar-collapsed]_&]:transition-none',
  ]))
})
