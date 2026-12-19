// @vitest-environment jsdom
/** Button delegates styling to standard shadcn/ui Button variants. */
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Button } from './fixtures/Button.tsx'

describe('Button styles', () => {
  it('maps DSH variants to standard shadcn Button data-variant attributes', () => {
    const cases = [
      ['primary', 'default'],
      ['ghost', 'ghost'],
      ['outline', 'outline'],
      ['toolbar', 'secondary'],
    ] as const
    for (const [variant, expected] of cases) {
      const { unmount } = render(createElement(Button, { variant }, 'Action'))
      expect(screen.getByRole('button', { name: 'Action' }).getAttribute('data-variant')).toBe(expected)
      unmount()
    }
  })

  it('maps md and sm sizes to standard shadcn Button data-size attributes', () => {
    const { rerender } = render(createElement(Button, { size: 'md' }, 'Action'))
    expect(screen.getByRole('button', { name: 'Action' }).getAttribute('data-size')).toBe('default')
    rerender(createElement(Button, { size: 'sm' }, 'Action'))
    expect(screen.getByRole('button', { name: 'Action' }).getAttribute('data-size')).toBe('sm')
  })
})
