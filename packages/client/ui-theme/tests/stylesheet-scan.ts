/**
 * Shared helpers for stylesheet-contract specs: flatten CSS text on disk into
 * rules and enumerate the package stylesheets those contracts range over.
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

/** One flattened CSS rule: its comma-separated selector parts and its declarations in source order. */
export interface CssRule {
  selectors: string[]
  declarations: [property: string, value: string][]
}

/** Root the package-wide stylesheet scans walk. */
const PACKAGES_DIR = join(import.meta.dirname, '../../..')

/**
 * Flatten a stylesheet into rules. Whitespace, declaration order, and trailing
 * semicolons are normalized away; nesting is not handled, which no sheet under
 * test uses, and at-rule preludes surface as selector-less rule boundaries.
 * @param css - stylesheet text.
 * @returns one entry per rule, in source order.
 */
export function parseRules(css: string): CssRule[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, ' ')
  const rules: CssRule[] = []
  // Destructuring defaults only satisfy noUncheckedIndexedAccess; both groups
  // are unconditional in the pattern.
  for (const [, selector = '', body = ''] of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const declarations = body
      .split(';')
      .map(part => part.trim())
      .filter(part => part.includes(':'))
      .map((part): [string, string] => {
        const colon = part.indexOf(':')
        return [part.slice(0, colon).trim(), part.slice(colon + 1).trim()]
      })
    rules.push({ selectors: selector.split(',').map(part => part.trim()), declarations })
  }
  return rules
}

/**
 * Half-open source span of one at-rule's block, excluding its prelude.
 * @param css - stylesheet text.
 * @param prelude - exact at-rule prelude to locate, without the opening brace.
 * @returns the block's brace offsets, or undefined when the prelude is absent.
 */
export function atRuleBlock(css: string, prelude: string): { start: number; end: number } | undefined {
  const opening = css.indexOf(`${prelude} {`)
  if (opening === -1) return undefined
  const start = css.indexOf('{', opening)
  let depth = 0
  for (let index = start; index < css.length; index += 1) {
    if (css[index] === '{') depth += 1
    else if (css[index] === '}') {
      depth -= 1
      if (depth === 0) return { start, end: index }
    }
  }
  throw new Error(`unbalanced braces after ${prelude}`)
}

/**
 * Custom-property names a value reads.
 * @param value - declaration value, possibly with nested var() calls.
 * @returns every referenced custom-property name, in source order.
 */
export function varReferences(value: string): string[] {
  return [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map(([, name = '']) => name)
}

/**
 * Every file shipped as package source whose name the predicate accepts,
 * excluding build output, installed dependencies, and dot directories.
 * Dot directories hold VCS metadata and per-test temporary roots rather than
 * shipped source, and their owner can remove one while a scan reads it.
 * @param accepts - filename predicate.
 * @param root - tree to walk, the packages directory by default.
 * @returns absolute paths under `root`, `/`-separated on every platform so
 *   specs can match repo-relative suffixes verbatim.
 */
export function packageFiles(accepts: (name: string) => boolean, root: string = PACKAGES_DIR): string[] {
  const found: string[] = []
  const walk = (dir: string): void => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name)
      if (entry.isDirectory()) {
        // Dot directories hold VCS metadata and the temporary roots each spec
        // creates inside the package tree, never shipped package source; a
        // concurrent owner can remove one while a scan reads it.
        if (!entry.name.startsWith('.') && entry.name !== 'node_modules' && entry.name !== 'lib' && entry.name !== 'dist') walk(path)
      } else if (accepts(entry.name)) found.push(path.replaceAll('\\', '/'))
    }
  }
  walk(root)
  return found
}

/**
 * Every CSS file shipped as package source.
 * @returns absolute stylesheet paths, `/`-separated on every platform.
 */
export function packageStylesheets(): string[] {
  return packageFiles(name => name.endsWith('.css'))
}

// jsdom misparses escaped pseudo-classes inside arbitrary variants. Use hex escapes instead.
function escapeSymbol(symbol: string): string {
  return '\\' + symbol.charCodeAt(0).toString(16).padStart(6, '0')
}

/**
 * Match a component's utility classes without assuming a single hashed class.
 * @param classes - Space-separated utilities.
 * @returns A compound selector.
 */
export function classSelector(classes: string): string {
  return classes.trim().split(/\s+/).map(name => '.' + name.replace(/[^\w-]/g, escapeSymbol)).join('')
}

/**
 * Installable Tailwind rules for jsdom, with nesting flattened as in Chromium.
 * @param styles - Component utilities used in the fixture.
 * @returns Compiled CSS text.
 */
export async function utilityRules(...styles: string[]): Promise<string> {
  const { compile } = await import('tailwindcss')
  const { transform, Features } = await import('lightningcss')
  const { readFileSync } = await import('node:fs')
  const theme = readFileSync(join(PACKAGES_DIR, '../node_modules/tailwindcss/theme.css'), 'utf8')
  const sheet = await compile(theme + '\n@tailwind utilities;')
  const css = sheet.build(styles.join(' ').split(/\s+/))
  return transform({ filename: 'utilities.css', code: Buffer.from(css), include: Features.Nesting })
    .code.toString().replace(/\\([^\w\s])/g, (_, symbol: string) => escapeSymbol(symbol))
}

/** Compile the application entry, including the native anchor fallbacks used by floating panels. */
export async function clientStylesheet(): Promise<string> {
  const { default: postcss } = await import('postcss')
  const { default: tailwindcss } = await import('@tailwindcss/postcss')
  const { readFile } = await import('node:fs/promises')
  const from = join(import.meta.dirname, '../src/styles/tailwind.css')
  const result = await postcss([tailwindcss()]).process(await readFile(from, 'utf8'), { from })
  return result.css
}

/** Read arbitrary Tailwind declarations for geometry tests that evaluate their length expressions. */
export function utilityProperties(classes: string): Record<string, string> {
  const properties: Record<string, string> = {}
  for (const token of classes.split(/\s+/)) {
    const match = /^\[([\w-]+):(.+)\]$/.exec(token)
    if (match) properties[match[1]!] = match[2]!.replaceAll('_', ' ').replaceAll(',', ', ')
  }
  return properties
}
