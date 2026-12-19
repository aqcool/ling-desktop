/**
 * WorkflowRunPanel's font-size-axis adoption as CSS text. jsdom has no
 * layout, so these read the declarations that make the run/phase headers and
 * the expanded member rows follow the Settings font-size preference: member
 * labels at the body size (--dsh-content-font-size / --dsh-content-font-delta),
 * the chrome around them on the secondary tier
 * (--dsh-content-font-size-secondary / --dsh-content-font-delta-secondary).
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const source = readFileSync(
  fileURLToPath(new URL('../src/client/WorkflowRunPanel.tsx', import.meta.url)),
  'utf8',
)

describe('WorkflowRunPanel font-size axis', () => {
  it('member labels ride the axis at the body size with matching row geometry', () => {
    expect(source).toContain('text-[length:var(--dsh-content-font-size,14px)]')
    expect(source).toContain('leading-[calc(24px+var(--dsh-content-font-delta,0px))]')
    expect(source).toContain('h-[calc(24px+var(--dsh-content-font-delta,0px))]')
  })

  it('member status and the empty placeholder read the secondary tier', () => {
    expect(source).toContain('text-[length:var(--dsh-content-font-size-secondary,13px)]')
    expect(source).toContain('leading-[calc(20px+var(--dsh-content-font-delta-secondary,0px))]')
  })

  it('the phase status column widens with the text so larger sizes do not truncate', () => {
    expect(source).toContain('w-[calc(132px+var(--dsh-content-font-delta-secondary,0px)*10)]')
  })
})
