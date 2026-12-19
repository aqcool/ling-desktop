import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(fileURLToPath(new URL('../src/client/SkillRow.tsx', import.meta.url)), 'utf8')

describe('SkillRow styles', () => {
  it('uses Tailwind utility classes instead of legacy CSS modules', () => {
    expect(source).not.toContain('.module.css')
    expect(source).toContain('stoppedSummary')
  })
})
