import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { PassphraseDialog } from './PassphraseDialog'

test('P2-085/P2-028: the unlock field has a reveal toggle and a format hint; the loss warning stands apart from Not now', async () => {
  render(<PassphraseDialog open onClose={() => {}} />)
  const dlg = screen.getByRole('dialog', { name: 'Unlock your library' })
  const field = within(dlg).getByLabelText('Passphrase')
  expect(field).toHaveAttribute('type', 'password')
  expect(field).toHaveAttribute('autocomplete', 'current-password')
  expect(field.getAttribute('placeholder')).toBeTruthy()
  expect(field.getAttribute('placeholder')).not.toBe('Passphrase')
  await userEvent.setup().click(within(dlg).getByRole('button', { name: 'Show Passphrase' }))
  expect(field).toHaveAttribute('type', 'text')
  const notes = [...dlg.querySelectorAll('p.note')].map((p) => p.textContent)
  const loss = notes.find((t) => /can’t be recovered/.test(t ?? ''))
  expect(loss).toBeTruthy()
  expect(loss).not.toMatch(/Not now/)
  expect(dlg).not.toHaveTextContent('Stored only on this device') // kept in memory unless Remember is ticked
})
