import { expect, it } from 'vitest'
import styles from '../src/client/stats.styles.ts'

it('isolates the sticky header within the stats view', () => {
  expect(styles.root.split(/\s+/)).toContain('isolate')
})
