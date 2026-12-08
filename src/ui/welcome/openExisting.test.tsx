import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import App from '../../App'
import { emptyCollection } from '../../model/types'
import { serializeCollection } from '../../model/yaml'
import { useLibrary } from '../../store/library'
import { listSources } from '../../storage/sources'
import { useToasts } from '../kit/toast'
import { tipText } from '../tooltip/testkit'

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
  useToasts.setState({ items: [] })
})

const text = serializeCollection(emptyCollection())
const handleOf = (body: string) => ({
  name: 'mine.yaml',
  getFile: async () => ({ name: 'mine.yaml', text: async () => body, lastModified: 1, size: body.length }),
  createWritable: async () => ({ write: async () => {}, close: async () => {} }),
  queryPermission: async () => 'granted',
  requestPermission: async () => 'granted',
})
const open = async () => {
  act(() => useLibrary.getState().load(emptyCollection()))
  const user = userEvent.setup()
  render(<App />)
  const dlg = await screen.findByRole('dialog', { name: 'Welcome to Linkr' })
  return { user, dlg, btn: within(dlg).getByRole('button', { name: /Open an existing linkr\.yaml/ }) }
}

test('Welcome offers Open an existing linkr.yaml, once (the Local tile no longer repeats it)', async () => {
  const { dlg, btn } = await open()
  expect(btn).not.toBeOff()
  expect(tipText(btn)).toEqual('Open a linkr.yaml from this computer')
  expect(within(dlg).queryByText(/Start fresh or open a linkr\.yaml/)).toBeNull() // P2-056: the button says it once
})

test('with File System Access: a picked file becomes a file source and Welcome closes', async () => {
  const h = handleOf(text)
  vi.stubGlobal('showOpenFilePicker', vi.fn(async () => [h]))
  const { user, btn } = await open()
  await user.click(btn)
  await waitFor(async () => expect(await listSources()).toMatchObject([{ kind: 'file', name: 'mine.yaml' }]))
  await waitFor(() => expect(document.querySelector('.welcome-modal')).toBeNull()) // the tour card shares the title
  expect([...store.values()]).toContain(h)
})

test('without it: opens a browser copy, closes Welcome and says so in a toast', async () => {
  const { user, dlg } = await open()
  const input = dlg.querySelector('input[type=file]') as HTMLInputElement
  await user.upload(input, new File([text], 'mine.yaml', { type: 'text/yaml' }))
  await waitFor(async () => expect(await listSources()).toMatchObject([{ kind: 'idb', name: 'mine.yaml' }]))
  await waitFor(() => expect(document.querySelector('.welcome-modal')).toBeNull()) // the tour card shares the title
  expect(useToasts.getState().items.map((t) => t.message)).toContain("Opened a copy in this browser; the original file isn't changed. Export to save a file.")
})

test('invalid YAML shows the error, keeps Welcome and refocuses the button', async () => {
  vi.stubGlobal('showOpenFilePicker', vi.fn(async () => [handleOf('groups: [: nope')]))
  const { user, dlg, btn } = await open()
  await user.click(btn)
  expect(await within(dlg).findByRole('alert')).toHaveTextContent(/not a valid linkr\.yaml/)
  expect(await listSources()).toEqual([])
  expect(btn).toHaveFocus()
})

test('cancelling the picker does nothing', async () => {
  vi.stubGlobal('showOpenFilePicker', vi.fn(async () => Promise.reject(new DOMException('x', 'AbortError'))))
  const { user, dlg, btn } = await open()
  await user.click(btn)
  expect(within(dlg).queryByRole('alert')).toBeNull()
  expect(await listSources()).toEqual([])
  expect(screen.getByRole('dialog', { name: 'Welcome to Linkr' })).toBeInTheDocument()
})
