import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import styles from '../src/client/QuestionComposer.styles.ts'

const theme = readFileSync(new URL('../../ui-theme/src/styles/tailwind.css', import.meta.url), 'utf8').replace(/\s+/g, ' ')

it('links question and option previews to separate overflow timelines', () => {
  expect(styles.questionTitle.split(/\s+/)).toEqual(expect.arrayContaining(['[timeline-scope:--question-copy]']))
  expect(styles.optionRow.split(/\s+/)).toEqual(expect.arrayContaining(['[timeline-scope:--description-copy]']))
  expect(styles.titlePreview.split(/\s+/)).toEqual(expect.arrayContaining([
    '[max-height:calc(3lh_+_2px)]',
    'overflow-hidden',
    '[scroll-timeline:--question-copy_block]',
    '[animation-name:ling-question-clipped]',
    '[animation-fill-mode:both]',
    '[animation-timeline:--question-copy]',
    '[.ling-question-composer-question-title[data-expanded]_&]:[max-height:none]',
    '[@supports_not_(animation-timeline:scroll())]:[max-height:none]',
    '[@supports_not_(animation-timeline:scroll())]:animate-none',
  ]))
  expect(styles.description.split(/\s+/)).toEqual(expect.arrayContaining([
    '[max-height:calc(2lh_+_2px)]',
    'overflow-hidden',
    '[scroll-timeline:--description-copy_block]',
    '[animation-name:ling-description-clipped]',
    '[animation-fill-mode:both]',
    '[animation-timeline:--description-copy]',
    '[.ling-question-composer-option-row[data-expanded]_&]:[max-height:none]',
    '[@supports_not_(animation-timeline:scroll())]:[max-height:none]',
    '[@supports_not_(animation-timeline:scroll())]:animate-none',
  ]))
  for (const name of ['ling-question-clipped', 'ling-description-clipped']) {
    const frames = theme.split(`@keyframes ${name} `)[1]?.split('}')[0]
    expect(frames).toContain('clip-path: inset(0 0 calc(1lh + 2px) 0)')
    expect(frames).toContain('margin-bottom: calc(-1lh - 2px)')
  }
})

it('reveals toggles on overflow or expansion, showing full copy without timeline support', () => {
  expect(styles.copyToggle.split(/\s+/)).toEqual(expect.arrayContaining([
    'invisible',
    '[.ling-question-composer-question-title[data-expanded]_&]:visible',
    '[.ling-question-composer-question-title[data-expanded]_&]:animate-none',
    '[.ling-question-composer-option-row[data-expanded]_&]:visible',
    '[.ling-question-composer-option-row[data-expanded]_&]:animate-none',
    '[@supports_not_(animation-timeline:scroll())]:hidden',
  ]))
  expect(styles.descriptionToggle.split(/\s+/)).toEqual(expect.arrayContaining([
    '[animation-name:ling-copy-toggle-shown]',
    '[animation-fill-mode:both]',
    '[animation-timeline:--description-copy]',
  ]))
  expect(styles.questionToggle.split(/\s+/)).toEqual(expect.arrayContaining([
    '[animation-name:ling-copy-toggle-shown]',
    '[animation-fill-mode:both]',
    '[animation-timeline:--question-copy]',
  ]))
  expect(theme).toContain('@keyframes ling-copy-toggle-shown { from, to { visibility: visible; } }')
})

it('keeps the question and choices in the card scrollport', () => {
  const source = readFileSync(new URL('../src/client/QuestionComposer.tsx', import.meta.url), 'utf8')
  expect(source).toContain('min-h-0')
  expect(source).toContain('overflow-y-auto')
  expect(styles.questionTitle.split(/\s+/)).toEqual(expect.arrayContaining(['shrink-0']))
})
