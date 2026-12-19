import { expect, it } from 'vitest'
import styles from '../src/client/StateDot.styles.ts'

it('keeps the status ring round and the two arcs inside their clips', () => {
  expect(styles.dot.split(/\s+/)).toEqual(expect.arrayContaining([
    'relative',
    '[&::after]:rounded-full',
    '[&::after]:[corner-shape:round]',
  ]))
  expect(styles.spinner.split(/\s+/)).toEqual(expect.arrayContaining(['relative']))
  expect(styles.spinnerTrack.split(/\s+/)).toEqual(expect.arrayContaining([
    'absolute',
    'box-border',
    '[border:var(--dsh-state-dot-stroke)_solid_currentColor]',
    'rounded-full',
    '[corner-shape:round]',
    '[inset:var(--dsh-state-dot-inset)]',
    'opacity-25',
  ]))
  expect(styles.spinnerClip.split(/\s+/)).toEqual(expect.arrayContaining([
    'ling-state-dot-spinner-clip',
    'absolute',
    'top-0',
    'w-1/2',
    'h-full',
    'overflow-hidden',
    'data-[side=left]:left-0',
    'data-[side=right]:right-0',
  ]))
  expect(styles.spinnerArc.split(/\s+/)).toEqual(expect.arrayContaining([
    '[top:var(--dsh-state-dot-inset)]',
    '[width:calc(200%_-_2_*_var(--dsh-state-dot-inset))]',
    '[height:calc(100%_-_2_*_var(--dsh-state-dot-inset))]',
    '[forced-color-adjust:none]',
    "[.ling-state-dot-spinner-clip[data-side='left']_&]:[left:var(--dsh-state-dot-inset)]",
    "[.ling-state-dot-spinner-clip[data-side='left']_&]:[border-color:currentColor_transparent_transparent_currentColor]",
    "[.ling-state-dot-spinner-clip[data-side='left']_&]:[transform:rotate(81deg)]",
    "[.ling-state-dot-spinner-clip[data-side='right']_&]:[right:var(--dsh-state-dot-inset)]",
    "[.ling-state-dot-spinner-clip[data-side='right']_&]:[border-color:currentColor_currentColor_transparent_transparent]",
    "[.ling-state-dot-spinner-clip[data-side='right']_&]:[transform:rotate(-81deg)]",
    "[@media(forced-colors:active)]:[.ling-state-dot-spinner-clip[data-side='left']_&]:[border-color:CanvasText_transparent_transparent_CanvasText]",
    "[@media(forced-colors:active)]:[.ling-state-dot-spinner-clip[data-side='right']_&]:[border-color:CanvasText_CanvasText_transparent_transparent]",
  ]))
})

it('keeps a static arc visible without CSS animations', () => {
  expect(styles.spinnerRotor).toContain('motion-safe:will-change-transform')
  expect(styles.spinnerArc).not.toContain('animation:')
})
