import { expect, it } from 'vitest'
import styles from '../src/client/SettingsRoot.styles.ts'

it('aligns the settings carrier with the expanded navigation rows', () => {
  expect(styles.triggerRow.split(/\s+/)).toEqual(expect.arrayContaining(['w-auto', 'mx-[var(--dsh-sidebar-paint-inset)]', 'my-1']))
  expect(styles.railRow.split(/\s+/)).toEqual(expect.arrayContaining(['[.ling-settings-root-trigger-row&]:w-9']))
  expect(Object.values(styles).join(' ')).not.toContain('data-signed-out')
})
