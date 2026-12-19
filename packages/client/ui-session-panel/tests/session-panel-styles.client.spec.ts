import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import styles from '../src/client/SessionPanel.styles.ts'

import { describe } from 'vitest'
import { utilityProperties } from '../../ui-theme/tests/stylesheet-scan.ts'
import conversation from '../../ui-conversation/src/client/skeleton/ConversationRoot.styles.ts'

const css = Object.values(styles).join(' ')
const theme = readFileSync(new URL('../../ui-theme/src/styles/tailwind.css', import.meta.url), 'utf8').replace(/\s+/g, ' ')

it('requests room only when the dock probe is marked, resetting inherited dimensions in sections', () => {
  expect(conversation.body).toContain(
    'has-[[data-session-panel-probe][data-session-panel-reserve]]:[--dsh-chat-end-reserve:calc(var(--panel-clear)_+_var(--panel-edge)_+_var(--panel-min-width))]',
  )
  expect(styles.panel.split(/\s+/)).toEqual(expect.arrayContaining([
    '[max-height:calc(var(--dsh-conversation-viewport-height,100dvh)_-_var(--dsh-composer-height,152px)_-_24px)]',
    'data-[session-panel=overlay]:[width:min(280px,calc(100%_-_2_*_var(--panel-edge)))]',
  ]))
  expect(styles.dockProbe.split(/\s+/)).toEqual(expect.arrayContaining(['absolute', 'h-0', 'invisible', 'pointer-events-none']))
  expect(styles.section.split(/\s+/)).toEqual(expect.arrayContaining([
    '[.ling-session-panel-panel>&]:[--dsh-composer-height:initial]',
    '[.ling-session-panel-panel>&]:[--dsh-conversation-viewport-height:initial]',
    '[.ling-session-panel-panel>&]:[--dsh-chat-end-inset:initial]',
  ]))
})

it('keeps dragging and fold affordances separate from the heading action', () => {
  expect(styles.grip.split(/\s+/)).toEqual(expect.arrayContaining([
    'absolute',
    'z-1',
    'opacity-0',
    '[.ling-session-panel-section[data-dragging]_&]:opacity-100',
  ]))
  expect(styles.headFoldIcon).toContain('[.ling-session-panel-section[data-section-collapsed]>.ling-session-panel-head>&]:opacity-100')
  expect(styles.actions).toContain('[.ling-session-panel-section[data-dragging]>.ling-session-panel-head>&]:invisible')
  expect(styles.section.split(/\s+/)).toEqual(expect.arrayContaining([
    'data-[dragging]:opacity-50',
    '[&[data-drop-target]::after]:absolute',
    '[&[data-drop-target]::after]:right-1.5',
    '[&[data-drop-target]::after]:left-1.5',
    '[&[data-drop-target]::after]:h-0.5',
    '[&[data-drop-target]::after]:rounded-[1px]',
    '[&[data-drop-target]::after]:[background:var(--dsw-alias-state-business-primary)]',
    "[&[data-drop-target]::after]:content-['']",
    '[&[data-drop-target]::after]:pointer-events-none',
    "[&[data-drop-target='before']::after]:[top:-1px]",
    "[&[data-drop-target='after']::after]:[bottom:-2px]",
  ]))
})

it('plays only marked entrances and exits and honors reduced motion', () => {
  expect(styles.panel.split(/\s+/)).toEqual(expect.arrayContaining([
    'data-[session-panel-motion=enter]:[animation:dsh-session-panel-enter_160ms_cubic-bezier(0.4,0,0.2,1)]',
    'data-[session-panel-motion=exit]:[animation:dsh-session-panel-exit_160ms_cubic-bezier(0.4,0,0.2,1)_forwards]',
    'data-[session-panel-motion=exit]:pointer-events-none',
  ]))
})

it('keeps action rows and the fold control aligned and reachable by keyboard', () => {
  expect(styles.panel.split(/\s+/)).toEqual(expect.arrayContaining([
    '[&_:where([data-session-panel-row])]:relative',
    '[&_:where([data-session-panel-row])]:gap-2',
    '[&_:where([data-session-panel-row])]:min-h-7',
    "[&_:where([data-session-panel-row]:has(>button[data-row-part='body']:focus-visible))]:[outline:var(--dsw-focus-ring-width)_solid_var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))]",
    "[&_:where([data-session-panel-row]>[data-row-part='body']:has([data-row-part='detail']))]:h-auto",
    "[&_:where([data-session-panel-row]>[data-row-part='menu']:is(:empty,:has(>[data-slot-factory]:only-child:empty)))]:hidden!",
    "[&_:where([data-session-panel-row]>[data-row-part='menu'])_button]:w-6",
  ]))
  expect(styles.fold.split(/\s+/)).toEqual(expect.arrayContaining([
    'gap-2',
    'min-h-7',
    "[&:where(:has(>button[data-row-part='body']:focus-visible))]:[outline:var(--dsw-focus-ring-width)_solid_var(--dsw-focus-ring-color,var(--dsw-alias-state-business-primary))]",
    "[&_:where([data-row-part='icon'])_svg]:w-3.5",
    '[&:where(:has(>button:focus-visible))]:text-muted-foreground',
    '[@media(hover:hover)]:[&:where(:hover)]:text-muted-foreground',
  ]))
})

const px = (value: string | undefined): number => {
  const match = /^(-?\d+(?:\.\d+)?)px$/.exec(value ?? '')
  if (match === null) throw new Error(`not a px length: ${String(value)}`)
  return Number(match[1])
}

describe('Session panel docking geometry', () => {
  const metrics = utilityProperties(conversation.body)
  const clear = px(metrics['--panel-clear'])
  const edge = px(metrics['--panel-edge'])
  const minWidth = px(metrics['--panel-min-width'])
  /** The reserve step for a reserve maximum, evaluated: clamped to 0..1px. */
  const reserveRoom = (reserveMax: number): number => Math.min(1, Math.max(0, (reserveMax - clear - edge - minWidth) * 10000000 + 1))
  /** The largest reserve the Conversation body can make (ui-conversation ConversationRoot.styles.ts), from its published width. */
  const bodyReserveMax = (viewportWidth: number, contentWidth: number): number =>
    viewportWidth - contentWidth - 16 - 16
  /**
   * Inline size of the Chat aside layer the probe queries: the frame's content width plus the end inset
   * its negative end margin reaches across. At rest the inset is the padding the frame leaves out;
   * during the entrance or exit the frame widens by the padding that is leaving while the magnitude of
   * that margin shrinks by the same amount.
   */
  const asideLayerWidth = (frameWidth: number, endMargin: number): number => frameWidth + endMargin
  /** CSS `round(nearest, width, 1px)` for a positive width: a halfway fraction goes toward positive infinity, as DOM clientWidth rounds. */
  const roundedToPixel = (width: number): number => Math.round(width)
  /** The same maximum recovered on the probe: 100cqw is the aside layer's width, rounded to whole pixels, less the same deductions. */
  const probeReserveMax = (layerWidth: number, contentWidth: number): number =>
    roundedToPixel(layerWidth) - contentWidth - 16 - 16
  const probeRule = styles.dockProbe.split(/\s+/).find(token => token.includes('--dsh-session-panel-reserve-room:'))!


  it('derives the docked width and the dock probe from one set of metrics', () => {
    expect([clear, edge, minWidth]).toEqual([40, 8, 300])
    const panel = utilityProperties(styles.panel)
    expect(panel['right']).toBe('var(--panel-edge)')
    expect(panel['width']).toBe(
      'clamp(var(--panel-min-width), calc(var(--dsh-chat-aside-gutter, 0px) - var(--panel-clear) - var(--panel-edge)), 360px)',
    )
    const probe = utilityProperties(styles.dockProbe)
    expect(probe['width']).toBe(
      'max(calc(var(--dsh-chat-aside-gutter, 0px) - var(--panel-clear) - var(--panel-edge) - var(--panel-min-width) + 1px),'
      + ' var(--dsh-session-panel-reserve-room))',
    )
    expect(styles.dockProbe).toContain('max-w-px')
  })

  it('mirrors the reserve maximum ui-conversation declares, replacing only its published inputs', () => {
    const maximum = utilityProperties(conversation.body)['--dsh-chat-end-reserve-max']!
    expect(maximum.startsWith('calc(') && maximum.endsWith(')')).toBe(true)
    // The probe repeats the body's own expression, with each input the body keeps to itself replaced by what the aside inherits.
    const publishedInputs = new Map([
      ['var(--dsh-conversation-viewport-width)', 'round(nearest, 100cqw, 1px)'],
      ['var(--dsh-chat-content-width-resolved)', 'var(--dsh-chat-content-width, 0px)'],
      ['var(--dsh-composer-side-clearance)', 'var(--dsh-composer-side-clearance, 16px)'],
    ])
    let inherited = maximum.slice('calc('.length, -1)
    for (const [published, local] of publishedInputs) {
      expect(inherited.split(published)).toHaveLength(2)
      inherited = inherited.replace(published, local)
    }
    // What follows the maximum is the panel's own share and the step; its three lengths come from the metrics rule above.
    const panelShare = Object.keys(metrics).filter(name => name.startsWith('--panel-')).map(name => `var(${name})`)
    expect(panelShare).toHaveLength(3)
    expect(utilityProperties(probeRule.slice(probeRule.indexOf('[--dsh-session-panel-reserve-room:')))['--dsh-session-panel-reserve-room']).toBe(
      `clamp(0px, calc((${inherited} - ${panelShare.join(' - ')}) * 10000000 + 1px), 1px)`,
    )
    // The probe is the only declaration of the step. Nothing publishes it from the
    // Conversation body or resets it in the message flow, so flipping it restyles the probe alone.
    expect(css.match(/--dsh-session-panel-reserve-room:/g)).toHaveLength(1)
    expect(css).not.toContain('--dsh-chat-end-reserve-max')
    expect(theme).toContain(
      "@property --dsh-session-panel-reserve-room { syntax: '<length>'; inherits: false; initial-value: 0px; }",
    )
  })

  it('keeps the probe step at its registered initial value in an embedded Conversation and outside one', () => {
    // A wide embedded frame satisfies the bare width comparison, so the gate is the main-occurrence marker alone.
    expect(probeReserveMax(1200, 720)).toBeGreaterThan(clear + edge + minWidth)
    // The sole declaration selects the probe only under a body that is not the embedded variant; every other
    // probe keeps the registered initial 0px, and only the gutter term can then give it room.
    expect(probeRule).toContain(":not([data-conversation-variant='embedded'])")
    expect(theme).toContain("@property --dsh-session-panel-reserve-room { syntax: '<length>'; inherits: false; initial-value: 0px; }")
    const embeddedProbeWidth = (gutter: number): number => Math.min(1, Math.max(0, gutter - clear - edge - minWidth + 1, 0))
    expect([embeddedProbeWidth(0), embeddedProbeWidth(347), embeddedProbeWidth(348), embeddedProbeWidth(1200)]).toEqual([0, 0, 1, 1])
  })

  it('matches the body\'s reserve maximum across the threshold, at fractional widths, and under an inset', () => {
    // Boundary: 380px of slack between the viewport and the column is the first that covers the 348px gutter plus
    // the body's 32px of composer overhead. Below it both derivations stay at 0; from it on both give 1px.
    const slack = (spare: number): [number, number] =>
      [reserveRoom(bodyReserveMax(1000 + spare, 1000)), reserveRoom(probeReserveMax(asideLayerWidth(1000, 0), 1000) + spare)]
    expect([379, 380, 381].map(slack)).toEqual([[0, 0], [1, 1], [1, 1]])
    // Halfway fractions round up as DOM clientWidth does: an unrounded clientWidth of 1259.5px is published as
    // 1260px and leaves exactly the 348px that covers the gutter. Without the rounding the step would miss by half a pixel.
    expect([1259.49, 1259.5, 1259.51].map(roundedToPixel)).toEqual([1259, 1260, 1260])
    expect(reserveRoom(probeReserveMax(1259.5, 880))).toBe(1)
    expect(reserveRoom(1259.5 - 880 - 16 - 16)).toBe(0)
    // At rest the unrounded clientWidth is the frame's content width plus the inset the negative margin reaches
    // across, and the body publishes the value rounded to a whole pixel.
    for (const contentWidth of [680, 720, 880]) {
      for (const inset of [0, 24, 348, 696]) {
        for (let whole = contentWidth + 370; whole <= contentWidth + 390; whole++) {
          for (const fraction of [0, 0.25, 0.49, 0.5, 0.51, 0.75]) {
            const unrounded = whole + fraction
            const layer = asideLayerWidth(unrounded - inset, inset)
            expect(layer).toBeCloseTo(unrounded, 9)
            const onProbe = reserveRoom(probeReserveMax(layer, contentWidth))
            expect(onProbe).toBe(reserveRoom(bodyReserveMax(roundedToPixel(unrounded), contentWidth)))
          }
        }
      }
    }
  })

  it('reads one reserve step throughout the entrance and exit, when the frame widens while the negative end margin shrinks', () => {
    // The fixed-column product geometry: a 1121px scrollport, a 720px column, and 295px of padding while the body makes room.
    const viewport = 1121
    const contentWidth = 720
    const restingInset = 295
    expect(asideLayerWidth(viewport - restingInset, restingInset)).toBe(viewport)
    // Padding on the scrollport and the margin on the layer share duration and curve; these are samples of the
    // padding on its way out (exit) or back in (entrance), with the frame and the margin magnitude moving together.
    for (const padding of [295, 286.642, 251.074, 176.764, 104.401, 58.998, 31.189, 14.339, 4.914, 0]) {
      const layer = asideLayerWidth(viewport - padding, padding)
      expect(layer).toBeCloseTo(viewport, 9)
      expect(reserveRoom(probeReserveMax(layer, contentWidth))).toBe(1)
    }
    // The frame alone narrows past the threshold well before the motion ends; the layer does not.
    expect(reserveRoom(probeReserveMax(viewport - 58.998, contentWidth))).toBe(0)
    // Where the body's largest reserve cannot cover the gutter, the step stays at 0.
    expect(reserveRoom(probeReserveMax(asideLayerWidth(1121, 0), 880))).toBe(0)
  })

  it('makes the probe 1px wide exactly from the gutter that holds the panel at its minimum width', () => {
    // The declarations above, evaluated: a width below 0 is used as 0, and max-width caps the probe at 1px.
    const probeWidth = (gutter: number, reserveMax = 0): number =>
      Math.min(1, Math.max(0, gutter - clear - edge - minWidth + 1, reserveRoom(reserveMax)))
    const dockedWidth = (gutter: number): number => Math.min(360, Math.max(minWidth, gutter - clear - edge))
    expect([probeWidth(0), probeWidth(347), probeWidth(347.5), probeWidth(348), probeWidth(900)]).toEqual([0, 0, 0.5, 1, 1])
    // At the first gutter that docks, the panel is at its minimum width and keeps both clearances.
    expect(dockedWidth(348)).toBe(minWidth)
    expect(348 - dockedWidth(348) - edge).toBe(clear)
    expect([dockedWidth(377), dockedWidth(500)]).toEqual([329, 360])
  })

  it('gives the probe room as well from the largest end reserve that covers the gutter, whatever the gutter is', () => {
    const probeWidth = (gutter: number, reserveMax: number): number =>
      Math.min(1, Math.max(0, gutter - clear - edge - minWidth + 1, reserveRoom(reserveMax)))
    // A 260px gutter holds no panel, and the transcript can leave 348px: room. This term is a step at 348px, as the
    // body's end inset is, so the probe has room exactly where the body makes it.
    expect([probeWidth(260, 347), probeWidth(260, 347.96), probeWidth(260, 348), probeWidth(260, 900)]).toEqual([0, 0, 1, 1])
    // The same answer once the transcript has made the 348px gutter, so making room does not change the decision.
    expect(probeWidth(348, 348)).toBe(1)
    // An embedded Chat View's body gives no reserve: only its gutter counts.
    expect([probeWidth(347, 0), probeWidth(348, 0)]).toEqual([0, 1])
  })

})
