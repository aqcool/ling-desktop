// @vitest-environment jsdom
/** Tag delegates styling to standard shadcn/ui Badge with semantic status tones. */
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Tag, type TagTone } from '../src/client/Tag.tsx'

const TONES: readonly TagTone[] = ['outline', 'solid', 'neutral', 'quiet', 'success', 'info', 'warning', 'danger']

describe('Tag styles', () => {
  it.each(TONES)('renders a shadcn badge for the %s tone', (tone) => {
    render(createElement(Tag, { tone }, tone))
    const el = screen.getByText(tone)
    expect(el.getAttribute('data-slot')).toBe('badge')
    expect(el.getAttribute('data-tone')).toBe(tone)
  })
})
