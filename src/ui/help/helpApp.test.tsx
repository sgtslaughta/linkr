import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import App from '../../App'
import { emptyCollection } from '../../model/types'
import { serializeCollection } from '../../model/yaml'
import { idbAdapter } from '../../storage/local'
import { saveSource, setActive } from '../../storage/sources'
import { useLibrary } from '../../store/library'
import { useUi } from '../../store/ui'
import { startAt } from '../sources/wizardTestkit'

beforeEach(async () => {
  await clear()
  location.hash = ''
  act(() => {
    useUi.setState({ dialog: null, help: { open: false, topicId: null } })
    useLibrary.getState().load(emptyCollection())
    useLibrary.getState().setStatus('idle')
  })
})

async function withSource() {
  await idbAdapter('s_test0001').save(serializeCollection(emptyCollection()), null)
  await saveSource({ id: 's_test0001', name: 'This browser', kind: 'idb' })
  await setActive('s_test0001')
}

test('a cold #/help/<topic> opens the panel over the library; #/help and unknown ids show the full page', async () => {
  await withSource()
  location.hash = '#/help/yaml-schema'
  const { unmount } = render(<App />)
  const panel = await screen.findByRole('dialog', { name: 'Help' })
  expect(within(panel).getByRole('heading', { level: 3, name: /YAML/ })).toBeInTheDocument()
  unmount()
  act(() => useUi.setState({ help: { open: false, topicId: null } }))
  for (const hash of ['#/help', '#/help/nope-x', '#/help/how-it-works']) {
    location.hash = hash
    const r = render(<App />)
    expect(await screen.findByRole('main')).toHaveClass('help-page')
    expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
    r.unmount()
  }
})

test('P3-078: Open full help from a panel topic, then Back, returns to that topic in the panel', async () => {
  await withSource()
  const user = userEvent.setup()
  location.hash = ''
  render(<App />)
  act(() => useUi.getState().openHelp('yaml-schema'))
  await user.click(within(await screen.findByRole('dialog', { name: 'Help' })).getByRole('button', { name: 'Open full help' }))
  expect(location.hash).toBe('#/help/yaml-schema?page')
  expect(await screen.findByRole('main')).toHaveClass('help-page')
  act(() => history.back())
  const panel = await screen.findByRole('dialog', { name: 'Help' })
  expect(within(panel).getByRole('heading', { level: 3, name: /YAML/ })).toBeInTheDocument()
})

test('a topic chosen on the full help page reads there, the nav staying mounted beside it: no panel, All topics goes back to the index', async () => {
  await withSource()
  const user = userEvent.setup()
  location.hash = '#/help'
  render(<App />)
  const nav = await screen.findByRole('navigation', { name: 'Help topics' })
  await user.click(within(await screen.findByRole('main')).getByRole('link', { name: 'Groups and links' }))
  expect(location.hash).toBe('#/help/groups-and-links?page')
  const main = await screen.findByRole('main')
  expect(main).toHaveClass('help-page')
  expect(within(main).getByRole('heading', { level: 1, name: 'Groups and links' })).toHaveFocus()
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  expect(document.querySelector('.help-panel')).toBeNull()
  expect(screen.getByRole('navigation', { name: 'Help topics' })).toBe(nav)
  expect(within(nav).getByRole('link', { current: 'page' })).toHaveAccessibleName('Groups and links')
  // a link to another topic stays on the page
  const related = within(main).getAllByRole('link').find((a) => a.getAttribute('href')?.endsWith('?page'))!
  await user.click(related)
  expect(location.hash).toMatch(/^#\/help\/[a-z0-9-]+\?page$/)
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'All topics' }))
  expect(location.hash).toBe('#/help')
  expect(await screen.findByRole('heading', { level: 1, name: 'Help' })).toBeInTheDocument()
})

test('help opened from the Welcome wizard keeps the wizard, even when the app re-renders', async () => {
  const user = userEvent.setup()
  render(<App />)
  const dlg = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await startAt(user, dlg, 'Remote', 'GitHub Gist')
  await user.type(within(dlg).getByLabelText('GitHub token'), 'ghp_abc')
  await user.click(within(dlg).getByRole('button', { name: /^Help: / }))
  expect(screen.getByRole('dialog', { name: 'Help' })).toBeInTheDocument()
  act(() => useLibrary.setState({ statusMessage: 'something changed' }))
  expect(within(dlg).getByLabelText('GitHub token')).toHaveValue('ghp_abc')
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Help' })).toBeNull()
  expect(within(dlg).getByLabelText('GitHub token')).toHaveValue('ghp_abc')
})
