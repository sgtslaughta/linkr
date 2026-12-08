import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { KeyboardHelp } from './KeyboardHelp'
import { Dialog } from './kit/Dialog'
import { HelpLink } from './help/HelpLink'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { LOCKED } from './readOnly'

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

test('the map lists the fixed keys (Move to, Select, Extend, Esc) apart from the rebindable ones', () => {
  render(<KeyboardHelp open onClose={() => {}} />)
  const fixed = screen.getByRole('table', { name: /Fixed keys/ })
  for (const row of [/Move to.*M/, /Select.*Space/, /Extend.*Shift/, /Close or clear.*Esc/]) {
    expect(within(fixed).getAllByRole('row').some((r) => row.test(r.textContent ?? ''))).toBe(true)
  }
  expect(within(fixed).queryByRole('button')).toBeNull()
  expect(screen.getByRole('rowheader', { name: 'Edit link or group' })).toBeInTheDocument()
})

test('it opens on Close, not on a Change button, and Reset all asks first', async () => {
  act(() => useLibrary.getState().edit((d) => void (d.settings.shortcuts = { edit: 'x' })))
  const user = userEvent.setup()
  render(<KeyboardHelp open onClose={() => {}} />)
  expect(document.activeElement).toHaveAccessibleName('Close')
  await user.click(screen.getByRole('button', { name: 'Reset all' }))
  const ask = screen.getByRole('dialog', { name: 'Reset all shortcuts?' })
  expect(useLibrary.getState().collection.settings.shortcuts).toEqual({ edit: 'x' })
  await user.click(within(ask).getByRole('button', { name: 'Reset all' }))
  expect(useLibrary.getState().collection.settings.shortcuts).toEqual({})
})

test('Dialog focuses the first task control, not a help link or a ⋯ menu', () => {
  render(
    <Dialog open title="T" onClose={() => {}}>
      <HelpLink topic="troubleshooting" />
      <button type="button" aria-haspopup="menu">More</button>
      <input aria-label="Name" />
    </Dialog>,
  )
  expect(document.activeElement).toHaveAccessibleName('Name')
})

test('a locked library says why in the Change tooltip (the one wording, T4/T10)', async () => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE), true)
    useLibrary.getState().setStatus('locked')
  })
  render(<KeyboardHelp open onClose={() => {}} />)
  await userEvent.hover(screen.getAllByRole('button', { name: /^Change / })[0])
  expect(await screen.findByRole('tooltip')).toHaveTextContent(LOCKED)
})
