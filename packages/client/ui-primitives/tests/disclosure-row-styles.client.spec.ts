import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const row = readFileSync(new URL('../src/client/DisclosureRow.tsx', import.meta.url), 'utf8')

it('scales the disclosure label, leading box and glyph on the chat font axis', () => {
  expect(row).toContain('text-[length:var(--dsh-content-font-size-secondary,13px)]')
  expect(row).toContain('leading-[calc(24px+var(--dsh-content-font-delta,0px))]')
  expect(row).toContain('min-h-[calc(24px+var(--dsh-content-font-delta,0px))]')
  expect(row).toContain('size-[calc(16px+var(--dsh-content-font-delta,0px))]')
  expect(row).toContain('[&_svg]:size-[calc(14px+var(--dsh-content-font-delta,0px))]')
})
