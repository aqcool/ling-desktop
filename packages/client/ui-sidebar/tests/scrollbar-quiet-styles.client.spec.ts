import { expect, it } from 'vitest'
import styles from '../src/client/SidebarRoot.styles.ts'

it('fades both thumbs only on the way to quiet, keeping the delay under reduced motion', () => {
  expect(styles.quietBars.split(/\s+/)).toEqual(expect.arrayContaining([
    '[.ling-sidebar-root-root&]:[--dsh-scrollbar-thumb:transparent]',
    '[.ling-sidebar-root-root&]:[--dsh-scrollbar-thumb-hover:transparent]',
    '[.ling-sidebar-root-root&]:[transition:--dsh-scrollbar-thumb_200ms_linear_500ms,--dsh-scrollbar-thumb-hover_200ms_linear_500ms]',
    'motion-reduce:[.ling-sidebar-root-root&]:[transition-duration:0s]',
  ]))
  expect(styles.root).not.toMatch(/(?:^|\s)\[transition:|scrollbar-gutter/)
  expect(styles.quietBars).not.toContain('scrollbar-gutter')
})
