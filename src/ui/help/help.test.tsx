import { readFileSync } from 'node:fs'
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
const nav = () => within(panel()).getByRole('navigation', { name: 'Help topics' })
const search = () => within(panel()).getByRole('searchbox', { name: 'Search help' })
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
  expect(within(nav()).getAllByRole('link')[0]).toHaveAccessibleName(/Git(Hub|Lab)/)
  await user.keyboard('{Enter}')
  expect(within(panel()).getByRole('heading', { level: 3, name: /Git(Hub|Lab)/ })).toBeInTheDocument()
  expect(location.hash).toMatch(/^#\/help\/storage-git(hub|lab)$/)
})

test('search matches body text and marks it in the line it was found in', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp())
  await user.type(search(), 'forgiven')
  const hit = within(nav()).getByRole('link', { name: 'Search operators' })
  expect(hit).toHaveAccessibleDescription(/small typos are forgiven/)
  expect(hit.querySelector('mark')).toHaveTextContent('forgiven')
  expect(within(nav()).getByRole('status')).toHaveTextContent('1 topic')
  act(() => useUi.getState().closeHelp())
})

test('a query under 2 letters keeps the topic list, not "No help matches"', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp())
  await user.type(search(), 'i')
  expect(within(nav()).getByRole('status')).toBeEmptyDOMElement()
  expect(within(nav()).getByRole('link', { name: 'Getting started' })).toBeInTheDocument()
  expect(within(nav()).queryByRole('button', { name: 'Clear search' })).toBeNull()
  act(() => useUi.getState().closeHelp())
})

test('matches inside code spans are marked too, and the code stays code (Q1)', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp())
  await user.type(search(), 'lr')
  const hit = within(nav()).getByRole('link', { name: 'Go-links' })
  expect(hit.querySelector('code mark')).toHaveTextContent(/^lr$/i)
  act(() => useUi.getState().closeHelp())
})

test('the nav stays beside an open topic: query, results and aria-current follow the topic', async () => {
  const user = userEvent.setup()
  render(<Shell />)
  blurred()
  await user.keyboard('?operators{Enter}')
  expect(within(panel()).getByRole('heading', { name: 'Related topics' })).toBeInTheDocument()
  expect(search()).toHaveValue('operators')
  expect(within(nav()).getByRole('link', { name: 'Search operators' })).toHaveAttribute('aria-current', 'page')
  const mounted = nav()
  await user.click(within(panel()).getByRole('button', { name: 'Smart collections' })) // a related topic
  expect(within(nav()).getByRole('link', { current: 'page' })).toHaveAccessibleName('Smart collections')
  // Clear search leaves the results for the sections; the topic stays open
  expect(within(panel()).getAllByRole('button', { name: 'All topics' })).toHaveLength(1) // one All topics control (Q13)
  await user.click(within(nav()).getByRole('button', { name: 'Clear search' }))
  expect(search()).toHaveValue('')
  expect(within(nav()).getByRole('link', { name: 'Smart collections' })).toHaveAttribute('aria-current', 'page')
  expect(within(panel()).getByRole('heading', { level: 3, name: 'Smart collections' })).toBeInTheDocument()
  expect(nav()).toBe(mounted) // one nav, never remounted by a topic change
})

test('Esc clears the search first, then closes help; no match offers Keyboard shortcuts and Clear search', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp())
  await user.type(search(), 'zzqx')
  expect(within(nav()).getByRole('status')).toHaveTextContent('No help matches “zzqx”')
  expect(within(nav()).getByRole('button', { name: 'Clear search' })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(search()).toHaveValue('')
  expect(panel()).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
})

test('the empty state\'s Keyboard shortcuts opens the shortcuts dialog, as the footer button does', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp())
  await user.type(search(), 'zzqx')
  await user.click(within(nav()).getByRole('button', { name: 'Keyboard shortcuts' }))
  expect(useUi.getState().help.open).toBe(false)
  expect(useUi.getState().dialog?.id).toBe('keyboard')
})

test('phones: Esc on Topics folds the open list before it closes help', async () => {
  const user = userEvent.setup()
  const mm = window.matchMedia
  window.matchMedia = ((q: string) => ({ matches: q.includes('max-width: 599px'), media: q, addEventListener() {}, removeEventListener() {} })) as unknown as typeof window.matchMedia
  try {
    render(<HelpPanel />)
    act(() => useUi.getState().openHelp('views'))
    const toggle = within(nav()).getByRole('button', { name: 'Topics' })
    await user.click(toggle)
    expect(nav()).toHaveAttribute('data-open')
    await user.keyboard('{Escape}')
    expect(nav()).not.toHaveAttribute('data-open')
    expect(toggle).toHaveFocus()
    expect(panel()).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  } finally {
    window.matchMedia = mm
  }
})

test('C1: a scrollIntoView that returns a Promise (Chromium) never becomes an effect cleanup', async () => {
  const user = userEvent.setup()
  const orig = Element.prototype.scrollIntoView
  Element.prototype.scrollIntoView = (() => Promise.resolve()) as unknown as typeof orig
  const errors: unknown[] = []
  const onErr = (e: ErrorEvent) => errors.push(e.error)
  window.addEventListener('error', onErr)
  try {
    render(<Shell />)
    act(() => useUi.getState().openHelp('views'))
    await user.click(within(nav()).getByRole('link', { name: 'Themes' }))
    await user.click(within(nav()).getByRole('link', { name: 'Custom CSS' }))
    expect(within(panel()).getByRole('heading', { level: 3, name: 'Custom CSS' })).toBeInTheDocument()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
    expect(screen.getByRole('searchbox', { name: 'Search' })).toBeInTheDocument() // the app is still there
    expect(errors).toEqual([])
  } finally {
    Element.prototype.scrollIntoView = orig
    window.removeEventListener('error', onErr)
  }
})

test('arrow keys move from the search field through the topic list; Enter opens', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp())
  await user.click(search())
  await user.keyboard('{ArrowDown}{ArrowDown}')
  const links = within(nav()).getAllByRole('link')
  expect(links[1]).toHaveFocus()
  await user.keyboard('{ArrowUp}{ArrowUp}')
  expect(search()).toHaveFocus()
  await user.keyboard('{ArrowDown}{Enter}')
  expect(useUi.getState().help.topicId).toBe('getting-started')
  expect(within(panel()).getByRole('heading', { level: 3, name: 'Getting started' })).toHaveFocus()
  act(() => useUi.getState().closeHelp())
})

test('phones: Topics opens the folded list in place and choosing a topic folds it again', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp('views'))
  const toggle = within(nav()).getByRole('button', { name: 'Topics' })
  expect(toggle).toHaveAttribute('aria-expanded', 'false')
  expect(nav()).not.toHaveAttribute('data-open')
  await user.click(toggle)
  expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(nav()).toHaveAttribute('data-open')
  await user.click(within(nav()).getByRole('link', { name: 'Themes' }))
  expect(nav()).not.toHaveAttribute('data-open')
  expect(within(panel()).getByRole('heading', { level: 3, name: 'Themes' })).toBeInTheDocument()
  // the fold is CSS only: below 600px the closed list is hidden, the bar sticks (helpnav.css)
  const css = readFileSync('src/ui/theme/helpnav.css', 'utf8')
  expect(css).toMatch(/@media \(max-width: 599px\)[\s\S]*\.help-nav:not\(\[data-open\]\) \.help-nav-list \{ display: none; \}/)
  expect(css).toMatch(/@media \(max-width: 599px\)[\s\S]*position: sticky/)
  act(() => useUi.getState().closeHelp())
})

test('116: a topic goes back to "All topics": the overview of every topic with its summary', async () => {
  const user = userEvent.setup()
  render(<HelpPanel />)
  act(() => useUi.getState().openHelp('views'))
  await user.click(within(panel()).getByRole('button', { name: 'All topics' }))
  expect(within(panel()).getByRole('heading', { level: 3, name: 'All topics' })).toHaveFocus()
  expect(within(panel()).getByRole('region', { name: 'Storage & sync' })).toBeInTheDocument()
  expect(within(nav()).queryByRole('link', { current: 'page' })).toBeNull()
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

test('loading #/help/<id> opens that topic over the library, marked in the nav', () => {
  location.hash = '#/help/yaml-schema'
  render(<Shell />)
  expect(within(panel()).getByRole('heading', { level: 3, name: /YAML/ })).toBeInTheDocument()
  expect(within(nav()).getByRole('link', { current: 'page' })).toHaveAttribute('href', '#/help/yaml-schema')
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
