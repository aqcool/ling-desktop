/** The Trajectory view keeps its sticky toolbar below the Conversation tab row's active bar. */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const source = readFileSync(new URL('../src/client/TrajectoryView.tsx', import.meta.url), 'utf8')

describe('trajectory view stacking', () => {
  it('isolates the view root so the sticky toolbar z-index stays inside it', () => {
    expect(source).toContain('isolate flex h-full')
  })
})
