import { act, render, screen, waitFor } from '@testing-library/react'
import { clear } from 'idb-keyval'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import App from '../App'
import type { Route } from '../app/route'
import { nav } from '../app/goBoot'
import { emptyCollection, type Collection, type Link } from '../model/types'
import { serializeCollection } from '../model/yaml'
import { useSources } from '../storage/connect'
import { idbAdapter } from '../storage/local'
import { saveSource, setActive } from '../storage/sources'
import { useLibrary } from '../store/library'
import { useToasts } from './kit/toast'
import { useGoRoute } from './useGoRoute'
import { openPalette } from './usePalette'

const PALETTE = 'Search links, groups and commands'

const T = '2026-01-01T00:00:00.000Z'
const L = (id: string, url: string, short: string): Link => ({ id, url, title: id, short, added: T, updated: T })
const lib = (): Collection => ({
  ...emptyCollection(),
  groups: [
    {
      id: 'g_aaaaaaaa',
      name: 'Dev',
      added: T,
      updated: T,
      groups: [],
      links: [
        L('l_aaaaaaa1', 'https://github.com/', 'gh'),
        L('l_aaaaaaa2', 'mailto:me@example.com', 'mail'),
        L('l_aaaaaaa3', 'file:///home/me/notes.txt', 'notes'),
      ],
    },
  ],
})

async function withSource() {
  await idbAdapter('s_edge0001').save(serializeCollection(lib()), null)
  await saveSource({ id: 's_edge0001', name: 'This browser', kind: 'idb' })
  await setActive('s_edge0001')
}
const visit = (url: string) => history.replaceState(null, '', url)

beforeEach(async () => {
  await clear()
  act(() => {
    useLibrary.getState().load(emptyCollection())
    useLibrary.getState().setStatus('idle')
  })
  useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
  useToasts.setState({ items: [] })
})
afterEach(() => {
  vi.restoreAllMocks()
  visit('/')
})

test('a mailto: shortname is handed off and the app still shows, without ?go=', async () => {
  await withSource()
  const go = vi.spyOn(nav, 'replace').mockImplementation(() => {})
  visit('/?go=mail')
  render(<App />)
  await waitFor(() => expect(go).toHaveBeenCalledWith('mailto:me@example.com'))
  await waitFor(() => expect(location.search).not.toContain('go='))
})

test('a file: shortname is never opened: the link is selected and a toast offers Copy', async () => {
  await withSource()
  const go = vi.spyOn(nav, 'replace').mockImplementation(() => {})
  visit('/?go=notes')
  render(<App />)
  await waitFor(() => expect(useLibrary.getState().selection.linkId).toBe('l_aaaaaaa3'))
  const t = useToasts.getState().items.at(-1)
  expect(t?.message).toBe('Linkr can’t open file: links from the web. Copy it instead.')
  expect(t?.action?.label).toBe('Copy')
  expect(go).not.toHaveBeenCalled()
  expect(location.search).not.toContain('go=')
})

test('the hash form replaces history, so Back leaves instead of looping', async () => {
  await withSource()
  visit('/#/go?q=zz')
  const before = history.length
  render(<App />)
  expect(await screen.findByRole('combobox', { name: PALETTE })).toHaveValue('zz')
  expect(location.hash).toBe('#/')
  expect(history.length).toBe(before)
})

test('a palette request while it is open updates the query', async () => {
  await withSource()
  visit('/?go=zz')
  render(<App />)
  expect(await screen.findByRole('combobox', { name: PALETTE })).toHaveValue('zz')
  act(() => openPalette('yy'))
  await waitFor(() => expect(screen.getByRole('combobox', { name: PALETTE })).toHaveValue('yy'))
})

function Harness({ route }: { route: Route }) {
  useGoRoute(route, false)
  return null
}

test('a chosen source that fails to open (sample still shown) falls back to the palette, never the sample', async () => {
  const go = vi.spyOn(nav, 'replace').mockImplementation(() => {})
  act(() => {
    useLibrary.getState().load(lib(), true)
    useLibrary.getState().setStatus('error', 'Token rejected — check it in Sources')
  })
  useSources.setState({ ready: true, activeId: 's_x', sample: true })
  visit('/?go=gh')
  render(<Harness route={{ kind: 'go', q: 'gh' }} />)
  await waitFor(() => expect(location.search).not.toContain('go='))
  expect(go).not.toHaveBeenCalled()
})
