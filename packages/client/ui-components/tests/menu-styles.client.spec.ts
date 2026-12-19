import { expect, it } from 'vitest'
import styles from '../src/client/Menu.styles.ts'

it('caps the scrolling menu against both viewport units', () => {
  expect(styles.scrollable.split(/\s+/)).toEqual(expect.arrayContaining([
    '[max-height:calc(100vh_-_12px_-_max(12px,var(--dsh-frame-overlay-top,12px)))]',
    '[max-height:calc(100dvh_-_12px_-_max(12px,var(--dsh-frame-overlay-top,12px)))]',
  ]))
})

it('keeps scrolling inside the viewport and honors the visible row count', () => {
  expect(styles.viewport.split(/\s+/)).toEqual(expect.arrayContaining([
    '[max-height:calc(var(--dsh-menu-visible-rows)_*_var(--dsh-menu-row-height))]',
    '[.ling-menu-scrollable_&]:overflow-y-auto',
  ]))
})
