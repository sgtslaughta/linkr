import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { findLink } from '../model/tree'
import { useLibrary } from '../store/library'
import { Wizard } from './sources/Wizard'
import { openPanel, section } from './theme-panel/testkit'

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

test('an unchanged legacy shortname and tag only warn: editing the title still saves', async () => {
  const c = structuredClone(SAMPLE)
  const l = c.groups.flatMap((g) => g.links)[0]
  l.short = 'Legacy Short'
  l.tags = ['my tag']
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: new RegExp(`^${c.groups.find((g) => g.links.includes(l))!.name}\\b`) }))
  await user.click(within(screen.getByRole('listbox')).getAllByRole('option')[0])
  await user.click(screen.getByRole('button', { name: 'Edit link' }))
  const form = screen.getByRole('dialog', { name: 'Edit link' })
  const short = within(form).getByLabelText('Short name')
  await user.type(within(form).getByLabelText('Title'), ' edited')
  await user.click(short)
  await user.tab()
  expect(short).not.toHaveAttribute('aria-invalid', 'true')
  expect(within(form).getByText('Use lowercase letters, numbers, - or _ only')).toBeInTheDocument()
  await user.click(within(form).getByRole('button', { name: 'Save' }))
  expect(screen.queryByRole('dialog', { name: 'Edit link' })).not.toBeInTheDocument()
  expect(findLink(useLibrary.getState().collection, l.id)?.link.title).toMatch(/ edited$/)
})

test('wizard: Continue with a wrong field focuses it (no dialog wrapper needed)', async () => {
  const user = userEvent.setup()
  render(<Wizard kind="github-file" fresh onDone={() => {}} />)
  await user.click(screen.getByRole('button', { name: 'Continue' }))
  await act(() => new Promise((r) => setTimeout(r, 5)))
  expect(screen.getByLabelText('Owner')).toHaveFocus()
})

test('a token with spaces offers "Remove spaces" and never shows the secret', async () => {
  const user = userEvent.setup()
  render(<Wizard kind="gist" fresh onDone={() => {}} />)
  const token = screen.getByLabelText('GitHub token')
  await user.type(token, ' ghp_secret ')
  await user.tab()
  const fix = screen.getByRole('button', { name: 'Remove spaces' })
  expect(document.body).not.toHaveTextContent('ghp_secret')
  await user.click(fix)
  expect(token).toHaveValue('ghp_secret')
})

test('a 8-11 character passphrase warns without blocking, and keeps the strength hint', async () => {
  const user = userEvent.setup()
  render(<Wizard kind="gist" fresh onDone={() => {}} />)
  await user.click(screen.getByRole('switch', { name: 'Encrypt this source' }))
  const pass = screen.getByLabelText('Passphrase', { selector: 'input' })
  await user.type(pass, 'abcdefghi')
  await user.tab()
  expect(pass).not.toHaveAttribute('aria-invalid', 'true')
  expect(pass).toHaveAccessibleDescription(/Use at least 12 characters/)
  expect(pass).toHaveAccessibleDescription(/Strength/)
})

test('Appearance colour field explains a rejected value and keeps it for fixing', async () => {
  const { user, panel } = await openPanel()
  const colors = await section(user, panel, 'Colors')
  const fg = within(colors).getByRole('textbox', { name: 'Text' })
  await user.clear(fg)
  await user.type(fg, 'red;blue{Enter}')
  expect(fg).toHaveValue('red;blue')
  expect(fg).toHaveAttribute('aria-invalid', 'true')
  expect(fg.getAttribute('aria-describedby')).toBeTruthy()
  expect(within(panel).getByRole('alert')).toHaveTextContent(/rgb\(.*colour name/)
  await user.clear(fg)
  await user.type(fg, '#333333{Enter}')
  expect(within(panel).queryByRole('alert')).toBeNull()
})
