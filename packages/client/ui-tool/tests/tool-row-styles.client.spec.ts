/** Consumer-local command wrapping and collapsed summary declarations; jsdom has no layout. */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const toolRowSource = readFileSync(fileURLToPath(new URL('../src/client/tool/components/ToolRow.tsx', import.meta.url)), 'utf8')
const bashRowSource = readFileSync(fileURLToPath(new URL('../src/client/tool/toolviews/bash-sample.tsx', import.meta.url)), 'utf8')
const programRowSource = readFileSync(fileURLToPath(new URL('../src/client/tool/components/ProgramCallRow.tsx', import.meta.url)), 'utf8')

function constValue(source: string, name: string): string {
  const match = new RegExp(`const ${name} = '([^']*)'`).exec(source)
  if (match === null) throw new Error(`Source has no \`const ${name}\``)
  return match[1] ?? ''
}

describe('expanded command wrapping', () => {
  it('opts ToolRow terminal and BashRow command input into command wrapping only', () => {
    const terminal = constValue(toolRowSource, 'TOOL_ROW_TERMINAL_CLASS')
    expect(terminal).toContain('[--dsl-terminal-command-whitespace:pre-wrap]')
    expect(toolRowSource).not.toContain('--dsl-terminal-line-whitespace')
    expect(bashRowSource).toContain('[--dsl-command-whitespace:pre-wrap]')
    expect(bashRowSource).not.toContain('--dsl-terminal-line-whitespace')
    const summary = constValue(toolRowSource, 'TOOL_ROW_SUMMARY_CLASS')
    expect(summary).toContain('truncate')
  })
})

describe('ToolRow summary line', () => {
  it('leaves row text color to the shared disclosure header', () => {
    const summary = constValue(toolRowSource, 'TOOL_ROW_SUMMARY_CLASS')
    const suffix = constValue(toolRowSource, 'SUMMARY_SUFFIX_CLASS')
    expect(summary).not.toMatch(/text-\[var\(--dsw-alias-label/)
    expect(suffix).not.toMatch(/text-\[var\(--dsw-alias-label/)
    expect(summary).not.toContain('hover:text-')
    expect(suffix).not.toContain('hover:text-')
  })

  it('keeps the summary suffix on one line and unshrunk', () => {
    const suffix = constValue(toolRowSource, 'SUMMARY_SUFFIX_CLASS')
    expect(suffix).toContain('flex-none')
    expect(suffix).toContain('whitespace-nowrap')
  })

  it('leaves the truncation to the summary text alone', () => {
    const summary = constValue(toolRowSource, 'TOOL_ROW_SUMMARY_CLASS')
    const suffix = constValue(toolRowSource, 'SUMMARY_SUFFIX_CLASS')
    expect(summary).toContain('truncate')
    expect(suffix).not.toContain('truncate')
  })

  it('sizes the summary texts from the secondary content tier', () => {
    for (const name of ['TOOL_ROW_SUMMARY_CLASS', 'SUMMARY_SUFFIX_CLASS', 'FILE_LINK_CLASS']) {
      const value = constValue(toolRowSource, name)
      expect(value).toContain('text-[length:var(--dsh-content-font-size-secondary,13px)]')
      expect(value).toContain('leading-[calc(24px+var(--dsh-content-font-delta,0px))]')
    }
  })
})

describe('ProgramCallRow header line', () => {
  it('renders the sub-call count as header text rather than a capsule', () => {
    const count = constValue(programRowSource, 'COUNT_CLASS')
    expect(count).toContain('flex-none')
    expect(count).toContain('text-[length:var(--dsh-content-font-size-secondary,13px)]')
    expect(count).toContain('text-[var(--dsw-alias-label-caption)]')
    expect(count).toContain('tabular-nums')
    expect(count).not.toMatch(/\b(bg-|rounded-|p[xytrbl]?-)/)
  })

  it('truncates the description and never the sub-call count or the settled state', () => {
    const description = constValue(programRowSource, 'DESCRIPTION_CLASS')
    const detail = constValue(programRowSource, 'DETAIL_CLASS')
    expect(description).toContain('flex-[0_1_auto]!')
    expect(description).toContain('min-w-0')
    expect(description).toContain('truncate')
    expect(detail).toContain('flex-none')
    expect(detail).toContain('whitespace-nowrap')
  })
})
