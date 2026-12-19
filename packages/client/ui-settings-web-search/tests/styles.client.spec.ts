/** The page stylesheet reads only theme tokens ui-theme defines, so no value silently falls back. */

import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8')
const page = read('../src/client/WebSearchCard.tsx')
/** The global sheets that define `--dsw-*` tokens: the design palette and the base scale. */
const theme = read('../../ui-theme/src/styles/tailwind.css')

describe('WebSearchCard stylesheet', () => {
  it('references only defined theme tokens', () => {
    const used = [...new Set([...page.matchAll(/var\((--dsw-[\w-]+)/g)].map(match => match[1]!))]
    expect(used.length).toBeGreaterThan(0)
    expect(used.filter(token => !theme.includes(`${token}:`))).toEqual([])
  })

  it('separates the sections by spacing, not hairlines', () => {
    const fetchSection = page.match(/<section className="([^"]*)" aria-labelledby="plugin-config-web-fetch-section"/)?.[1]
    expect(fetchSection).toContain('mt-8')
    expect(fetchSection).not.toContain('border')
  })

  it('separates the provider menu block from the panel below it by spacing, not a hairline', () => {
    const field = page.match(/function ProviderSelect[\s\S]*?<div className="([^"]*)"/)?.[1]
    expect(field).toContain('pt-2 pb-3')
    expect(field).not.toContain('border')
  })

  it('sets the settings below the provider menu on a gray panel', () => {
    expect(page).toContain('rounded-[var(--dsw-radius-md)] bg-muted')
  })

  it('colors the provider list notice with the error state token', () => {
    const notice = page.match(/function ReadFailure[\s\S]*?<div className="([^"]*)" role="status"/)?.[1]
    expect(notice).toContain('text-destructive')
  })
})
