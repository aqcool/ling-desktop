import { expect, it } from 'vitest'
import styles from '../src/client/PluginManagerPage.styles.ts'

it('adjusts page insets and input font size for narrow and coarse screens', () => {
  expect(styles.page.split(/\s+/)).toEqual(expect.arrayContaining(['[@media(max-width:767px)]:[--plugin-page-inset:20px]']))
  const coarse = Object.values(styles).join(' ').split(/\s+/).filter(value => value.includes('pointer:coarse'))
  expect(coarse.some(value => value.endsWith(':text-[16px]'))).toBe(true)
})

it('limits hover to capable devices and keeps keyboard focus independent', () => {
  for (const token of Object.values(styles).join(' ').split(/\s+/)) {
    if (token.includes(':hover') && !token.startsWith('hover:')) expect(token).toContain('hover:hover')
    if (token.includes('focus-visible')) expect(token).not.toContain('hover:hover')
  }
})

it('offers press feedback on touch screens', () => {
  expect(styles.cardLink.split(/\s+/)).toEqual(expect.arrayContaining(['active:[background:var(--dsw-alias-interactive-bg-active)]']))
  expect(styles.iconButton).toContain('[&:active:not(:disabled)]:[background:var(--dsw-alias-interactive-bg-active)]')
  expect(styles.deleteButton).toContain('[&:active:not(:disabled)]:[background:var(--dsw-alias-interactive-bg-hover-danger,var(--dsw-alias-interactive-bg-hover))]')
})
