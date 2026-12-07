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
