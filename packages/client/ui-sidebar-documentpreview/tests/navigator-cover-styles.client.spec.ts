import { expect, it } from 'vitest'
import styles from '../src/client/TextPreview.styles.ts'

it('hides covered siblings while keeping the navigator visible, including narrow windows', () => {
  expect(styles.content.split(/\s+/)).toEqual(expect.arrayContaining([
    '[--navigator-covered:initial]',
    "[&>[data-slot-factory='sidebar.files.navigator']]:[--navigator-covered:initial]",
    '[&>*]:[visibility:var(--navigator-covered,inherit)]',
    "[&:has(>[data-slot-factory='sidebar.files.navigator']>[data-files-navigator-mode='fill'])]:[--navigator-covered:hidden]",
    "[@media(width_<_768px)]:[&:has(>[data-slot-factory='sidebar.files.navigator']>[data-files-navigator-mode])]:[--navigator-covered:hidden]",
  ]))
})
