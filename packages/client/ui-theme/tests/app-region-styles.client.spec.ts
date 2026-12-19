/** Keep drag ownership on the shell mark and Windows title bar, and pin chrome geometry. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { packageFiles, packageStylesheets, parseRules, type CssRule } from './stylesheet-scan.ts'

/** The one stylesheet allowed to declare a darwin window drag region, relative to packages/. */
const SHELL_SHEET = 'client/ui-theme/src/styles/tailwind.css'

/** The mark that stylesheet's rule selects, as authored. */
const SHELL_DRAG_SELECTOR = "html[data-platform='darwin'] [data-window-drag]"

const WINDOWS_CAPTION = 'client/ui-layout/src/client/AppFrame.styles.ts'
const WINDOWS_CAPTION_SELECTOR = '[[data-windows-titlebar]_&::before]:[-webkit-app-region:drag]'
const DRAG_MARK = 'data-window-drag'
const DRAG_MARK_PATTERN = /data-window-drag(?![\w-])/
const PACKAGES_DIR = fileURLToPath(new URL('../../../', import.meta.url))

interface ChromeRow {
  markup: string
  selector: string
  geometry?: string[]
}

const CHROME_ROWS: ChromeRow[] = [
  {
    markup: 'client/ui-settings-general/src/client/SettingsRoot.tsx', selector: 'css.dragBand',
    geometry: ['h-11'],
  },
  {
    markup: 'client/ui-settings-account/src/client/OnboardingSurface.tsx', selector: 'inset-2',
    geometry: ['inset-2'],
  },
  {
    markup: 'client/ui-sidebar/src/client/SidebarRoot.tsx', selector: 'css.topStrip',
    geometry: ['h-13'],
  },
  {
    markup: 'client/ui-sidebar/src/client/SidebarRoot.tsx', selector: 'css.logoRow',
    geometry: ['h-15'],
  },
  {
    markup: 'client/ui-conversation/src/client/skeleton/ConversationHeader.tsx', selector: 'HEADER_CLASS',
    geometry: ['min-h-12'],
  },
  {
    markup: 'client/ui-dockkit/src/client/components/TabPanel.tsx', selector: 'css.tabStrip',
    geometry: ['h-7', '[padding:10px_6px_0_var(--dsh-dockkit-strip-inline-start,10px)]'],
  },
  {
    markup: 'client/ui-plugin-manager/src/client/PluginManagerPage.tsx', selector: 'css.pageHead',
  },
  {
    markup: 'client/ui-plugin-manager/src/client/PluginManagerPage.tsx', selector: 'css.detailTop',
  },
  {
    markup: 'client/ui-plugin-manager/src/client/PluginManagerPage.tsx', selector: 'css.moreHead',
  },
  {
    markup: 'client/ui-settings-account/src/client/PlatformOverlay.tsx', selector: 'h-12',
    geometry: ['h-12'],
  },
]

/**
 * Whether a rule declares a window drag region. Matches the prefixed and
 * unprefixed property and tolerates `!important`, so a creative spelling cannot
 * slip a drag surface past this check.
 * @param rule - one flattened rule.
 * @returns true when the rule declares a drag region.
 */
function declaresDrag(rule: CssRule): boolean {
  return rule.declarations
    .some(([property, value]) => /^(-webkit-)?app-region$/.test(property) && /^drag(\s|!|$)/.test(value))
}

/**
 * Selectors of a sheet's drag rules.
 * @param css - stylesheet text.
 * @returns the declaring selectors, in source order.
 */
function dragSelectors(css: string): string[] {
  return parseRules(css)
    .filter(declaresDrag)
    .map(rule => rule.selectors.join(', '))
}

/**
 * Every sheet in the package tree that declares a window drag region.
 * @returns one entry per declaring sheet, sorted by path, selectors in source order.
 */
function dragOwners(): { file: string; selectors: string[] }[] {
  const utilityOwners = packageFiles(name => /\.tsx?$/.test(name))
    .filter(file => file.includes('/src/client/'))
    .flatMap((file) => {
      const source = readFileSync(file, 'utf8')
      const selectors = source.match(/[^\s`"]*\[(?:-webkit-)?app-region:drag\]/g) ?? []
      return selectors.length === 0 ? [] : [{ file: underPackages(file), selectors }]
    })
  return packageStylesheets()
    .flatMap((file) => {
      const selectors = dragSelectors(readFileSync(file, 'utf8'))
      return selectors.length === 0 ? [] : [{ file: underPackages(file), selectors }]
    })
    .concat(utilityOwners)
    .sort((left, right) => left.file.localeCompare(right.file))
}

/**
 * Opening tags of one TSX file. Braces and quoted strings are kept whole, so a
 * `>` inside a prop expression or an attribute value does not end the tag.
 * @param source - TSX file text.
 * @returns each opening tag's text, in source order.
 */
function openingTags(source: string): string[] {
  const tags: string[] = []
  let index = 0
  while (index < source.length) {
    const open = source.indexOf('<', index)
    if (open === -1) break
    if (!/[A-Za-z]/.test(source[open + 1] ?? '')) {
      index = open + 1
      continue
    }
    let depth = 0
    let quote: string | undefined
    let end = open + 1
    for (; end < source.length; end += 1) {
      const character = source[end]!
      if (quote !== undefined) {
        if (character === quote) quote = undefined
        continue
      }
      if (character === '"' || character === "'" || character === '`') {
        quote = character
        continue
      }
      if (character === '{') depth += 1
      else if (character === '}') depth -= 1
      else if (character === '>' && depth === 0) break
    }
    tags.push(source.slice(open, end + 1))
    index = end + 1
  }
  return tags
}

/**
 * Whether a JSX tag references a manifest row's class, as `css.<row>`.
 * @param tag - one opening tag's text.
 * @param row - the manifest row.
 * @returns true when the tag names the row's class through any local alias.
 */
function referencesRow(tag: string, row: ChromeRow): boolean {
  return tag.includes(row.selector)
}

/**
 * A package-relative path for a failure message.
 * @param file - absolute path under packages/.
 * @returns the path below packages/.
 */
function underPackages(file: string): string {
  return file.slice(file.lastIndexOf('/packages/') + '/packages/'.length)
}

describe('window drag-region ownership', () => {
  it('rejects a drag declaration and passes no-drag', () => {
    expect(dragSelectors('.a { -webkit-app-region: drag; }')).toEqual(['.a'])
    expect(dragSelectors('.a { -webkit-app-region: drag !important; }')).toEqual(['.a'])
    expect(dragSelectors('.a { app-region: drag; }')).toEqual(['.a'])
    expect(dragSelectors('.a { -webkit-app-region: no-drag; }')).toEqual([])
    expect(dragSelectors('.a { app-region: no-drag !important; }')).toEqual([])
  })

  it('declares the window drag surface in exactly two places', () => {
    // Rows mark themselves instead of each sheet declaring its own drag, so the
    // tree holds one darwin rule — the mark rule in the shell sheet — plus the
    // Windows caption row, which is that platform's own chrome. A third
    // declaration, a per-sheet row rule, or a darwin band on the frame fails here.
    expect(dragOwners()).toEqual([
      { file: WINDOWS_CAPTION, selectors: [WINDOWS_CAPTION_SELECTOR] },
      { file: SHELL_SHEET, selectors: [SHELL_DRAG_SELECTOR] },
    ])
  })

  it('keeps the pinned height and insets of each chrome row', async () => {
    for (const row of CHROME_ROWS) {
      if (!row.geometry) continue
      const path = join(PACKAGES_DIR, row.markup)
      let utilities: string
      if (row.selector.startsWith('css.')) {
        const source = path.replace('TabPanel.tsx', 'dockkit.tsx').replace(/\.tsx$/, '.styles.ts')
        const { default: styles } = await import(source) as { default: Record<string, string> }
        utilities = styles[row.selector.slice(4)]!
      } else {
        utilities = readFileSync(path, 'utf8')
      }
      for (const token of row.geometry) expect(utilities, row.markup).toContain(token)
    }
  })

  it('marks its own window drag in every chrome row’s markup', () => {
    for (const row of CHROME_ROWS) {
      const marked = openingTags(readFileSync(join(PACKAGES_DIR, row.markup), 'utf8'))
        .filter(tag => DRAG_MARK_PATTERN.test(tag) && referencesRow(tag, row))
      expect(marked, `${row.markup} ${row.selector}`).toHaveLength(1)
    }
  })

  it('finds the drag mark on exactly the chrome rows the manifest names', () => {
    // A mark on any other element — a content container, a wrapper, a row that
    // has no manifest entry — would drag the window over something that is not
    // window chrome, so the two lists must match exactly.
    const found: string[] = []
    for (const file of packageFiles(name => name.endsWith('.tsx'))) {
      if (!file.includes('/src/')) continue
      for (const tag of openingTags(readFileSync(file, 'utf8'))) {
        if (!DRAG_MARK_PATTERN.test(tag)) continue
        const row = CHROME_ROWS.find(candidate => file.endsWith(`/${candidate.markup}`) && referencesRow(tag, candidate))
        found.push(row === undefined ? `${underPackages(file)} <unmatched ${DRAG_MARK} tag>` : `${row.markup} ${row.selector}`)
      }
    }
    expect(found.sort()).toEqual(CHROME_ROWS.map(row => `${row.markup} ${row.selector}`).sort())
  })
})
