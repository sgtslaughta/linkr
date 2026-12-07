import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from '../Shell'
import { HelpLink } from './HelpLink'
import { HelpPanel } from './HelpPanel'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'

beforeEach(() => {
  location.hash = ''
  act(() => {
    useUi.setState({ dialog: null, help: { open: false, topicId: null } })
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})

const panel = () => screen.getByRole('dialog', { name: 'Help' })
const search = () => screen.getByRole('combobox', { name: 'Search help' })
const blurred = () => (document.activeElement as HTMLElement | null)?.blur()

test('? opens the panel with the search field focused', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  blurred()
  await user.keyboard('?')
  expect(panel()).toBeInTheDocument()
  expect(search()).toHaveFocus()
})

test('typing narrows the results; Enter opens the first and shows #/help/<id>', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  blurred()
  await user.keyboard('?token')
  const first = within(screen.getByRole('listbox', { name: 'Help topics' })).getAllByRole('option')[0]
  expect(first).toHaveTextContent(/Git(Hub|Lab)/)
  await user.keyboard('{Enter}')
  expect(within(panel()).getByRole('heading', { level: 3, name: /Git(Hub|Lab)/ })).toBeInTheDocument()
  expect(location.hash).toMatch(/^#\/help\/storage-git(hub|lab)$/)
})

test('Back returns to the results and keeps the query; related topics end the article', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  blurred()
  await user.keyboard('?operators{Enter}')
  expect(within(panel()).getByRole('heading', { name: 'Related topics' })).toBeInTheDocument()
  await user.click(within(panel()).getByRole('button', { name: 'Back to results' }))
  expect(search()).toHaveValue('operators')
  expect(location.hash).toBe('')
})

test('116: a topic opened without a search goes back to "All topics"', () => {
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp('views'))
  expect(within(panel()).getByRole('button', { name: 'All topics' })).toBeInTheDocument()
  expect(within(panel()).queryByRole('button', { name: 'Back to results' })).toBeNull()
  act(() => useUi.getState().closeHelp())
})

test('? typed in a text field or the YAML editor stays text', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'a?')
  expect(screen.getByRole('searchbox', { name: 'Search' })).toHaveValue('a?')
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  const cm = document.body.appendChild(document.createElement('div'))
  cm.className = 'cm-editor'
  const inner = cm.appendChild(document.createElement('div'))
  inner.tabIndex = 0
  inner.focus()
  await user.keyboard('?')
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  cm.remove()
})

test('Esc closes, returns focus and restores the hash', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  const opener = screen.getByRole('searchbox', { name: 'Search' })
  act(() => opener.focus())
  location.hash = '#/x'
  act(() => useUi.getState().openHelp('yaml-schema'))
  expect(location.hash).toBe('#/help/yaml-schema')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  expect(opener).toHaveFocus()
  expect(location.hash).toBe('#/x')
})

test('loading #/help/<id> opens that topic over the library', () => {
  location.hash = '#/help/yaml-schema'
  render(<Shell />)
  expect(within(panel()).getByRole('heading', { level: 3, name: /YAML/ })).toBeInTheDocument()
})

test('a HelpLink opens its topic', async () => {
  const user = userEvent.setup()
  render(
    <>
      <HelpLink topic="search-operators" />
      <HelpPanel />
    </>,
  )
  const btn = screen.getByRole('button', { name: 'Help: Search operators' })
  await user.click(btn)
  expect(within(panel()).getByRole('heading', { level: 3, name: 'Search operators' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(btn).toHaveFocus()
})

test('footer: Open full help goes to #/help; Keyboard shortcuts opens that dialog; the Shell offers Take the tour', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  act(() => useUi.getState().openHelp())
  expect(within(panel()).getByRole('button', { name: 'Take the tour' })).toBeInTheDocument()
  await user.click(within(panel()).getByRole('button', { name: 'Keyboard shortcuts' }))
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
  act(() => useUi.getState().closeDialog())
  act(() => useUi.getState().openHelp())
  await user.click(within(panel()).getByRole('button', { name: 'Open full help' }))
  expect(location.hash).toBe('#/help')
})

test('Open full help on an open topic takes that topic to the full help page', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  act(() => useUi.getState().openHelp('yaml-schema'))
  await user.click(within(panel()).getByRole('button', { name: 'Open full help' }))
  expect(location.hash).toBe('#/help/yaml-schema?page')
  expect(useUi.getState().help.open).toBe(false)
})

test('the keyboard topic lists changed shortcuts read-only and hands over to the rebinding dialog', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  act(() => useLibrary.getState().edit((d) => void (d.settings.shortcuts.next = 'n')))
  act(() => useUi.getState().openHelp('keyboard-shortcuts'))
  expect(within(panel()).getByRole('heading', { name: 'Your changes' })).toBeInTheDocument()
  await user.click(within(panel()).getByRole('button', { name: 'Change shortcuts…' }))
  expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument()
})
