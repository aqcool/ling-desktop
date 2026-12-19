// @vitest-environment jsdom
/** RiskConfirmation uses Modal + shadcn Button + Checkbox with Tailwind layout. */
import { createElement } from 'react'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { RiskConfirmation } from '../src/client/RiskConfirmation.tsx'

describe('RiskConfirmation styles', () => {
  it('renders warning dialog with shadcn action buttons', () => {
    render(createElement(RiskConfirmation, {
      open: true,
      title: 'Confirm',
      description: 'Desc',
      acknowledgeLabel: 'I understand',
      cancelLabel: 'Cancel',
      closeLabel: 'Close',
      confirmLabel: 'Proceed',
      acknowledged: false,
      onAcknowledgedChange: () => {},
      onCancel: () => {},
      onConfirm: () => {},
    }))
    expect(screen.getByRole('dialog', { name: 'Confirm' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Cancel' }).getAttribute('data-slot')).toBe('button')
    expect(screen.getByRole('button', { name: 'Proceed' }).getAttribute('data-slot')).toBe('button')
  })
})
