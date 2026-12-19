import { expect, it } from 'vitest'
import { hoverPlacement } from '../src/client/HoverCard.styles.ts'

it('prefers the requested side and gap for compact hover cards', () => {
  expect(hoverPlacement(true, 'start', 12)).toEqual({ side: 'left', sideOffset: 12, align: 'start' })
  expect(hoverPlacement(true, 'end')).toEqual({ side: 'right', sideOffset: 8, align: 'start' })
})

it('positions full previews below the trigger before viewport collision handling', () => {
  expect(hoverPlacement(false, 'start').side).toBe('bottom')
})
