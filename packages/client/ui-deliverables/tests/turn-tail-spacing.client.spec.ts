/** Source checks for the changed-files and explicit-delivery layout. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const read = (name: string): string =>
  readFileSync(fileURLToPath(new URL(`../src/client/${name}`, import.meta.url)), 'utf8')

describe('deliverables layout', () => {
  it('keeps the first file-section offset and removes the second', () => {
    expect(read('ChangedFiles.tsx')).toContain('mt-1 flex min-w-0 flex-col')
    const deliveries = read('Deliverables.tsx')
    expect(deliveries).toContain('mt-1 flex min-w-0 flex-col')
    expect(deliveries).toContain('data-[after-changes=true]:mt-0')
    expect(deliveries).toContain('gap-2.5')
    const card = read('PresentedFileCard.tsx')
    expect(card).toContain('h-[60px]')
    expect(card).toContain('px-2.5 py-2')
    expect(card).toContain('box-border grid size-10')
    expect(card).toContain('border-[0.5px] border-solid border-[var(--dsw-alias-border-l1)]')
    expect(card).toMatch(/<FileTypeIcon path=\{file\.path\} size=\{20\} \/>/)
    expect(card).toContain('text-[13px] leading-5 font-medium')
    expect(card).toContain('text-[10px] leading-4 font-normal')
  })
})
