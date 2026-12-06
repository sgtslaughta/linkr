import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../App'
import { emptyCollection } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useLibrary } from '../store/library'
import { listSources } from '../storage/sources'
import { runWizard } from './sources/wizardTestkit'

// Real file handles are structured-cloneable; this fake (it has methods) is not, so idb keeps values by reference.
const store = vi.hoisted(() => new Map<string, unknown>())
vi.mock('idb-keyval', () => ({
  get: async (k: string) => store.get(k),
  set: async (k: string, v: unknown) => void store.set(k, v),
  del: async (k: string) => void store.delete(k),
  clear: async () => store.clear(),
  update: async (k: string, f: (v: unknown) => unknown) => void store.set(k, f(store.get(k))),
}))

afterEach(() => {
  vi.unstubAllGlobals()
  store.clear()
})

test('Open file with a picked handle makes the file itself the source', async () => {
  const disk = { text: serializeCollection(emptyCollection()), lastModified: 1 }
  const file = () => ({ name: 'links.yaml', text: async () => disk.text, lastModified: disk.lastModified, size: disk.text.length })
  const handle = {
    name: 'links.yaml',
    getFile: async () => file(),
    createWritable: async () => ({ write: async (t: string) => void (disk.text = t), close: async () => void disk.lastModified++ }),
    queryPermission: async () => 'granted',
    requestPermission: async () => 'granted',
  }
  vi.stubGlobal('showOpenFilePicker', vi.fn(async () => [handle]))
  act(() => useLibrary.getState().load(emptyCollection()))
  const user = userEvent.setup()
  render(<App />)
  const dlg = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  await user.click(within(dlg).getByRole('button', { name: /Open URL or file/ }))
  await user.click(within(dlg).getByRole('button', { name: /Open a file instead/ }))
  await user.click(within(dlg).getByRole('button', { name: /Choose file/ }))
  await runWizard(user, dlg)
  await waitFor(async () => expect(await listSources()).toMatchObject([{ kind: 'file', name: 'links.yaml' }]))
  const [src] = await listSources()
  expect(store.get(`fh:${src.id}`)).toBe(handle)
  expect(await screen.findByText('Saved · links.yaml')).toBeInTheDocument()
})
