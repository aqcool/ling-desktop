import { expect, it } from 'vitest'
import styles from '../src/client/Forge.styles.ts'

it('wraps the message while keeping its trailing action on one line', () => {
  expect(styles.notice.split(/\s+/)).toEqual(expect.arrayContaining([
    'flex',
    'flex-wrap',
    '[gap:4px_8px]',
    '[&>span]:[flex:1_1_10em]',
    '[&>span]:min-w-0',
    '[&>button]:flex-none',
    '[&>button]:ms-auto',
    '[&>button]:whitespace-nowrap',
  ]))
})
