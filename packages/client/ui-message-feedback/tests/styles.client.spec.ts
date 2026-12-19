import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const FILES = ['MessageFeedbackActions', 'FeedbackDialog'] as const

describe.each(FILES)('%s Tailwind styles', (name) => {
  const source = readFileSync(
    fileURLToPath(new URL(`../src/client/${name}.tsx`, import.meta.url)),
    'utf8',
  )

  it('uses Tailwind utility classes instead of legacy CSS modules', () => {
    expect(source).not.toContain('.module.css')
    expect(source).toContain('rounded-full')
  })
})
