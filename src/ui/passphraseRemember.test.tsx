import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { PassphraseDialog } from './PassphraseDialog'
import { PassForm } from './sources/PassForm'

const unlock = vi.hoisted(() => vi.fn(async () => true))
vi.mock('../storage/connect', () => ({ unlock, activeSource: () => ({ id: 's1', name: 'Work' }) }))

const LOSS = /If you lose this passphrase, your links can’t be recovered\./

beforeEach(() => unlock.mockClear())

async function unlockWith(remember: boolean) {
  const user = userEvent.setup()
  render(<PassphraseDialog open onClose={() => {}} />)
  const dlg = screen.getByRole('dialog', { name: 'Unlock your library' })
  await user.type(within(dlg).getByLabelText('Passphrase'), 'correct horse')
  if (remember) await user.click(within(dlg).getByRole('checkbox', { name: /Remember on this device/ }))
  await user.click(within(dlg).getByRole('button', { name: 'Unlock' }))
  return dlg
}

test('10.4: ticking Remember on this device asks unlock to store the passphrase, and warns about it', async () => {
  const user = userEvent.setup()
  render(<PassphraseDialog open onClose={() => {}} />)
  const dlg = screen.getByRole('dialog', { name: 'Unlock your library' })
  expect(dlg).not.toHaveTextContent('stored unencrypted')
  await user.click(within(dlg).getByRole('checkbox', { name: /Remember on this device/ }))
  expect(dlg).toHaveTextContent('The passphrase will be stored unencrypted in this browser')
  await user.type(within(dlg).getByLabelText('Passphrase'), 'correct horse')
  await user.click(within(dlg).getByRole('button', { name: 'Unlock' }))
  expect(unlock).toHaveBeenCalledWith('correct horse', true)
})

test('10.4: without Remember the passphrase is kept in memory only (remember=false)', async () => {
  await unlockWith(false)
  expect(unlock).toHaveBeenCalledWith('correct horse', false)
})

test('10.5: the unlock dialog and the new-passphrase form both say a lost passphrase cannot be recovered', () => {
  const { unmount } = render(<PassphraseDialog open onClose={() => {}} />)
  expect(screen.getByRole('dialog', { name: 'Unlock your library' })).toHaveTextContent(LOSS)
  unmount()
  render(<PassForm submit="Encrypt" onSubmit={async () => {}} />)
  expect(screen.getByText(LOSS)).toBeInTheDocument()
})
