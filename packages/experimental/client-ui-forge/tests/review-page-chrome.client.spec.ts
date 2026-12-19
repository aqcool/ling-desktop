import { expect, it } from 'vitest'
import styles from '../src/client/review-page/ReviewPage.styles.ts'

it('uses platform clearances on the list and details only on macOS', () => {
  expect(styles.list).toContain("[[data-platform='darwin']_&]:[padding-top:min(var(--dsh-frame-top-clearance,0px),var(--dsh-frame-leading-clearance,0px))]")
  expect(styles.detailBar.split(/\s+/)).toEqual(expect.arrayContaining([
    "[[data-platform='darwin']_.ling-review-page-page-list-hidden_.ling-review-page-detail-header>&]:[padding-left:max(0px,calc(var(--dsh-frame-leading-clearance,0px)_-_20px))]",
    "[[data-platform='darwin']_.ling-review-page-page-list-hidden_.ling-review-page-detail>&]:[padding-left:max(20px,var(--dsh-frame-leading-clearance,0px))]",
    "[@container_forge-review_(max-width:880px)]:[[data-platform='darwin']_.ling-review-page-page-detail_.ling-review-page-detail-header>&]:[padding-left:max(0px,calc(var(--dsh-frame-leading-clearance,0px)_-_12px))]",
    "[@container_forge-review_(max-width:880px)]:[[data-platform='darwin']_.ling-review-page-page-detail_.ling-review-page-detail>&]:[padding-left:max(12px,var(--dsh-frame-leading-clearance,0px))]",
  ]))
  expect(styles.listHeader.split(/\s+/)).toEqual(expect.arrayContaining([
    'pt-3.5',
    'pb-2',
    "[[data-platform='darwin']_&]:pt-[11px]",
    "[[data-platform='darwin']_&]:pb-[11px]",
  ]))
  for (const token of Object.values(styles).join(' ').split(/\s+/)) {
    if (token.includes('var(--dsh-frame-')) expect(token).toContain("data-platform='darwin'")
    expect(token).not.toMatch(/--dsh-frame-[\w-]+:/)
  }
})

it('shows the page name only when the bar has room', () => {
  expect(styles.namedButton.split(/\s+/)).toEqual(expect.arrayContaining([
    'w-auto',
    'whitespace-nowrap',
    '[@container_forge-review-bar_(max-width:520px)]:w-7',
    '[@container_forge-review-bar_(max-width:520px)]:p-0',
  ]))
  expect(styles.pageName.split(/\s+/)).toEqual(expect.arrayContaining(['[@container_forge-review-bar_(max-width:520px)]:hidden']))
})

it('folds only the narrow detail header and respects reduced motion', () => {
  expect(styles.headerFold.split(/\s+/)).toEqual(expect.arrayContaining([
    'grid',
    '[grid-template-rows:1fr]',
    '[@container_forge-review_(max-width:880px)]:[transition:grid-template-rows_var(--ds-transition-duration)_var(--ds-ease-in-out)]',
    '[@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:[grid-template-rows:0fr]',
    'motion-reduce:transition-none',
  ]))
  expect(styles.headerFoldBody.split(/\s+/)).toEqual(expect.arrayContaining([
    'min-h-0',
    '[@container_forge-review_(max-width:880px)]:overflow-hidden',
    '[@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:invisible',
    '[@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:[transition:visibility_0s_linear_var(--ds-transition-duration)]',
    'motion-reduce:[.ling-review-page-detail-header[data-folded]_&]:transition-none',
  ]))
  expect(styles.foldToggle.split(/\s+/)).toEqual(expect.arrayContaining([
    'hidden',
    '[@container_forge-review_(max-width:880px)]:inline-flex',
  ]))
  expect(styles.primary).toContain('[@container_forge-review_(max-width:880px)]:[.ling-review-page-detail-header[data-folded]_&]:hidden')
})
