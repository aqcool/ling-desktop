// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { StateDot } from '@deepseek-ai/dsh-client-ui-components/client'
import type { StateDotState } from '@deepseek-ai/dsh-client-ui-components/client'

afterEach(cleanup)

describe('StateDot', () => {
  it.each(['done', 'warning', 'ongoing', 'error', 'idle'] as const)('renders state %s as data-state', (state) => {
    const { container } = render(<StateDot state={state} />)
    const dot = container.firstElementChild as HTMLElement
    expect(dot.dataset['state']).toBe(state)
    expect(dot.getAttribute('aria-hidden')).toBe('true')
  })

  it('renders solid states as a dot and ongoing as one arc inside two clip windows', () => {
    const { container, rerender } = render(<StateDot state="done" />)
    expect(container.firstElementChild?.tagName).toBe('SPAN')
    rerender(<StateDot state="ongoing" />)
    const spinner = container.firstElementChild as HTMLElement
    expect(spinner.dataset['state']).toBe('ongoing')
    // Each half-width window clips one copy of the ring; rotating them against
    // each other is what opens and closes the arc.
    const sides = [...spinner.querySelectorAll<HTMLElement>('[data-side]')]
    expect(sides.map(side => side.dataset['side'])).toEqual(['left', 'right'])
    expect(sides.map(side => side.firstElementChild === null)).toEqual([false, false])
  })

  it('sizes via the size prop in both shapes', () => {
    const { container, rerender } = render(<StateDot state="done" size={12} />)
    const dot = container.firstElementChild as HTMLElement
    expect(dot.style.width).toBe('12px')
    expect(dot.style.height).toBe('12px')
    rerender(<StateDot state="ongoing" size={12} />)
    const ring = container.firstElementChild as HTMLElement
    expect(ring.style.width).toBe('12px')
    expect(ring.style.height).toBe('12px')
  })

  it('defaults solid dots to 10px and the ongoing loader to 14px', () => {
    const { container, rerender } = render(<StateDot state="done" />)
    const dot = container.firstElementChild as HTMLElement
    expect(dot.style.width).toBe('10px')
    expect(dot.style.height).toBe('10px')
    rerender(<StateDot state="ongoing" />)
    const spinner = container.firstElementChild as HTMLElement
    expect(spinner.style.width).toBe('14px')
    expect(spinner.style.height).toBe('14px')
  })

  it('scales the ring stroke and its inset with the glyph size', () => {
    const { container } = render(<StateDot state="ongoing" size={24} />)
    const spinner = container.firstElementChild as HTMLElement
    expect(spinner.style.getPropertyValue('--dsh-state-dot-stroke')).toBe('2px')
    expect(spinner.style.getPropertyValue('--dsh-state-dot-inset')).toBe('1.5px')
  })

  it('rejects unknown states at the type level', () => {
    const bad = (state: StateDotState) => state
    // @ts-expect-error 'paused' is not one of the five states
    expect(bad('paused')).toBe('paused')
  })
})

it('renders completed steps with a check and pending steps without one', () => {
  const { container, rerender } = render(<StateDot state="done" appearance="step" size={16} />)
  expect(container.querySelector('[data-state="done"] svg')).toBeTruthy()
  rerender(<StateDot state="idle" appearance="step" size={16} />)
  expect(container.querySelector('[data-state="idle"] svg')).toBeNull()
  expect(container.firstElementChild?.classList.contains('rounded-full')).toBe(true)
})

it('aligns all three Motion loops to the document clock, respecting reduced motion and teardown', () => {
  const previous = Object.getOwnPropertyDescriptor(Element.prototype, 'animate')
  const media = Object.assign(new EventTarget(), { matches: false })
  vi.stubGlobal('matchMedia', () => media)
  const timeline = Object.getOwnPropertyDescriptor(document, 'timeline')
  Object.defineProperty(document, 'timeline', { configurable: true, value: { currentTime: 375 } })
  const animations: { currentTime: number; cancel: ReturnType<typeof vi.fn> }[] = []
  Object.defineProperty(Element.prototype, 'animate', { configurable: true, value: () => {
    const control = { currentTime: 0, cancel: vi.fn(), play: vi.fn(), pause: vi.fn(), playbackRate: 1 }
    animations.push(control)
    return control
  } })
  try {
    const view = render(<StateDot state="ongoing" />)
    expect(animations.map(a => a.currentTime)).toEqual([375, 375, 375])
    view.rerender(<StateDot state="ongoing" size={20} />)
    expect(animations).toHaveLength(3)
    media.matches = true
    media.dispatchEvent(new Event('change'))
    expect(animations.every(a => a.cancel.mock.calls.length > 0)).toBe(true)
    media.matches = false
    media.dispatchEvent(new Event('change'))
    expect(animations).toHaveLength(6)
    view.unmount()
    expect(animations.every(a => a.cancel.mock.calls.length > 0)).toBe(true)
    media.dispatchEvent(new Event('change'))
    expect(animations).toHaveLength(6)
  } finally {
    vi.unstubAllGlobals()
    if (previous) Object.defineProperty(Element.prototype, 'animate', previous)
    else Reflect.deleteProperty(Element.prototype, 'animate')
    if (timeline) Object.defineProperty(document, 'timeline', timeline)
    else Reflect.deleteProperty(document, 'timeline')
  }
})
