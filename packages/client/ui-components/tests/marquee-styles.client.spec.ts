import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import styles from '../src/client/Marquee.styles.ts'

const theme = readFileSync(new URL('../../ui-theme/src/styles/tailwind.css', import.meta.url), 'utf8').replace(/\s+/g, ' ')

it('clips at rest and travels only when requested', () => {
  expect(styles.text.split(/\s+/)).toEqual(expect.arrayContaining([
    'overflow-hidden',
    'text-ellipsis',
    'whitespace-nowrap',
    'data-[marquee]:text-clip',
    'data-[marquee]:[mask-image:linear-gradient(to_right,transparent,#000_12px,#000_calc(100%_-_12px),transparent)]',
    'data-[marquee]:[animation:dsh-marquee-arrive_0s_var(--dsh-marquee-duration)_forwards]',
  ]))
  expect(styles.travel.split(/\s+/)).toEqual(expect.arrayContaining([
    '[.ling-marquee-text[data-marquee]>&]:inline-block',
    '[.ling-marquee-text[data-marquee]>&]:[animation:dsh-marquee-travel_var(--dsh-marquee-duration)_linear_forwards]',
  ]))
  expect(styles.travel.split(/\s+/)).not.toContain('inline-block')
  expect(theme).toContain('@keyframes dsh-marquee-travel { to { transform: translateX(calc(-1 * var(--dsh-marquee-range))); } }')
  expect(theme).toContain('@keyframes dsh-marquee-arrive { to { mask-image: linear-gradient(to right, transparent, #000 12px); } }')
})

it('holds the far edge without animation under reduced motion', () => {
  expect(styles.text.split(/\s+/)).toEqual(expect.arrayContaining([
    'motion-reduce:data-[marquee]:[mask-image:linear-gradient(to_right,transparent,#000_12px)]',
    'motion-reduce:data-[marquee]:animate-none',
  ]))
  expect(styles.travel.split(/\s+/)).toEqual(expect.arrayContaining([
    'motion-reduce:[.ling-marquee-text[data-marquee]>&]:animate-none',
    'motion-reduce:[.ling-marquee-text[data-marquee]>&]:[transform:translateX(calc(-1_*_var(--dsh-marquee-range)))]',
  ]))
})
