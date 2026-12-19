/** Account-owned sidebar spacing and total control heights. */
import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const source = readFileSync(new URL('../src/client/AccountMenu.tsx', import.meta.url), 'utf8')

it('fills the settings carrier', () => {
  expect(source).toContain('className="flex-1 min-w-0"')
})

it('includes padding and borders in the 32px Settings row', () => {
  expect(source).toContain('box-border')
  expect(source).toContain('h-8')
  expect(source).toContain('data-[collapsed=true]:size-9')
})
