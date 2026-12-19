import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(
  fileURLToPath(new URL('../src/client/GoalCommandInputView.tsx', import.meta.url)),
  'utf8',
)

describe('GoalCommandInputView typography', () => {
  it('types the command bubble like the user bubble without legacy CSS modules', () => {
    expect(source).not.toContain('.module.css')
    expect(source).toContain('text-[14px]')
  })
})
