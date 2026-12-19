import { expect, it } from 'vitest'
import styles from '../src/client/Tooltip.styles.ts'

it('wraps long tooltips and keeps pinned content reachable', () => {
  expect(styles.bubble.split(/\s+/)).toEqual(expect.arrayContaining([
    'w-max',
    'box-border',
    '[max-width:min(50vw,calc(100vw_-_24px))]',
    '[max-height:calc(100vh_-_24px)]',
    'wrap-break-word',
    'data-[pinned]:pointer-events-auto',
  ]))
  expect(styles.body.split(/\s+/)).toEqual(expect.arrayContaining(['overflow-auto', '[align-items:safe_center]']))
  expect(styles.label.split(/\s+/)).toEqual(expect.arrayContaining(['min-w-0']))
})
