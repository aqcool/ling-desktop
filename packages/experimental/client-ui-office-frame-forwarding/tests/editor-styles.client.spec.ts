import { expect, it } from 'vitest'
import styles from '../src/client/Editor.styles.ts'

it('fits the sheet flush to the document with internal header dividers', () => {
  expect(styles.editor.split(/\s+/)).toEqual(expect.arrayContaining(['flex-col', 'h-full']))
  expect(styles.documentArea.split(/\s+/)).toEqual(expect.arrayContaining(['flex-1', 'min-h-0']))
  expect(styles.sheet.split(/\s+/)).toEqual(expect.arrayContaining([
    'grid',
    '[grid-template-columns:42px_minmax(0,1fr)]',
    '[grid-template-rows:22px_minmax(0,1fr)]',
  ]))
  expect(styles.headerCorner.split(/\s+/)).toEqual(expect.arrayContaining([
    'border-0',
    'rounded-none',
    '[border-bottom:0.5px_solid_var(--dsw-alias-border-l3)]',
    '[border-right:0.5px_solid_var(--dsw-alias-border-l3)]',
  ]))
  expect(styles.rowHeaders.split(/\s+/)).toEqual(expect.arrayContaining([
    '[&_button]:rounded-none',
    '[border-right:0.5px_solid_var(--dsw-alias-border-l3)]',
  ]))
  expect(styles.columnHeaders.split(/\s+/)).toEqual(expect.arrayContaining([
    '[&_button]:rounded-none',
    '[border-bottom:0.5px_solid_var(--dsw-alias-border-l3)]',
  ]))
  for (const part of [styles.sheet, styles.documentArea]) {
    expect(part).not.toMatch(/(?:^|\s)(?:m[xytrbl]?|p[xytrbl]?|gap|border)-/)
  }
})

it('keeps document overlays above the page and headers on a themed background', () => {
  expect(styles.surface.split(/\s+/)).toEqual(expect.arrayContaining(['z-1']))
  expect(styles.canvas.split(/\s+/)).toEqual(expect.arrayContaining(['z-1']))
  expect(styles.pageGaps.split(/\s+/)).toEqual(expect.arrayContaining(['z-1']))
  expect(styles.pagePreviews.split(/\s+/)).toEqual(expect.arrayContaining(['z-2']))
  expect(styles.pageLoading.split(/\s+/)).toEqual(expect.arrayContaining(['z-3']))
  expect(styles.painting.split(/\s+/)).toEqual(expect.arrayContaining(['z-3']))
  expect(styles.playbackControls.split(/\s+/)).toEqual(expect.arrayContaining(['z-2']))
  expect(styles.headerCorner.split(/\s+/)).toEqual(expect.arrayContaining(['[background:var(--dsw-alias-bg-layer-1)]']))
  expect(styles.columnHeaders.split(/\s+/)).toEqual(expect.arrayContaining(['[background:var(--dsw-alias-bg-layer-1)]']))
  expect(styles.rowHeaders.split(/\s+/)).toEqual(expect.arrayContaining(['[background:var(--dsw-alias-bg-layer-1)]']))
  expect(styles.viewport.split(/\s+/)).toEqual(expect.arrayContaining(['overflow-auto']))
})
