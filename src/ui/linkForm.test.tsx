import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LinkForm } from './LinkForm'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { findLink } from '../model/tree'
import { reloadTips } from './bookmarkletTips'

const DEV = 'g_00000002'
const GAMES = 'g_00000006'

beforeEach(() => {
  localStorage.clear()
  reloadTips()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

const form = () => screen.getByRole('dialog', { name: 'Add link' })

test('Add link always shows where the link goes: a Group select set to the current group (R17)', async () => {
  const user = userEvent.setup()
  render(<LinkForm groupId={DEV} onClose={() => {}} />)
  const group = within(form()).getByRole('combobox', { name: 'Group' })
  expect(group).toHaveValue(DEV)
  await user.selectOptions(group, GAMES)
  await user.type(within(form()).getByLabelText('URL'), 'https://moved.example')
  await user.click(within(form()).getByRole('button', { name: 'Save' }))
  const id = useLibrary.getState().selection.linkId!
  expect(findLink(useLibrary.getState().collection, id)?.group.id).toBe(GAMES)
})

test('P2-063: a fix button sits beside its message, in one row, not on a row of its own', async () => {
  const user = userEvent.setup()
  render(<LinkForm groupId={DEV} onClose={() => {}} />)
  const f = within(form()).getByLabelText('Shortname')
  await user.type(f, 'gh')
  await user.tab()
  const fix = await within(form()).findByRole('button', { name: /^Use gh-/ })
  const row = fix.closest('.note-fix')!
  expect(row).not.toBeNull()
  expect(row.querySelector('small.err')).toHaveTextContent(/already used/)
})

test('the link field is called Shortname and says how to use it', () => {
  render(<LinkForm groupId={DEV} onClose={() => {}} />)
  const f = within(form()).getByLabelText('Shortname')
  expect(f).toHaveAccessibleDescription(/Unique\. Type lr <shortname> in the address bar to open it/)
})

test('the bookmarklet is a draggable chip at the end of the fields, above the pinned actions, not a button', () => {
  render(<LinkForm groupId={DEV} onClose={() => {}} />)
  const chip = within(form()).getByRole('link', { name: 'Save to Linkr' })
  expect(chip).not.toHaveClass('btn')
  expect(chip.closest('.bm-tip')).toHaveTextContent('Drag to bookmarks bar:')
  expect(within(form()).getByRole('link', { name: 'Linkr' }).closest('.bm-tip')).toBe(chip.closest('.bm-tip'))
  const save = within(form()).getByRole('button', { name: 'Save' })
  expect(save.compareDocumentPosition(chip) & Node.DOCUMENT_POSITION_PRECEDING).toBeTruthy()
  expect(chip.closest('.fields')).not.toBeNull()
})
