import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { markBookmarkletDone, OFF_KEY, reloadTips, setAutoLookup, setTipsOff } from './bookmarkletTips'
import { LinkForm } from './LinkForm'

const GROUP = SAMPLE.groups[0].id
const html = (title: string, desc = '') => new Response(`<title>${title}</title>${desc ? `<meta name="description" content="${desc}">` : ''}`, { headers: { 'content-type': 'text/html' } })
const mockFetch = (fn: (u: string, o: RequestInit) => Promise<Response>) => vi.stubGlobal('fetch', vi.fn(fn))
const url = () => screen.getByRole('textbox', { name: 'URL' })
const title = () => screen.getByRole('textbox', { name: 'Title' })
const desc = () => screen.getByRole('textbox', { name: 'Description' })
const wait = (ms: number) => act(() => new Promise<void>((r) => setTimeout(r, ms)))

beforeEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
  reloadTips()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})
const open = () => render(<LinkForm groupId={GROUP} onClose={() => {}} />)
const paste = async (u: string) => {
  await userEvent.click(url())
  await userEvent.paste(u)
}

test('a valid URL prefills the fallback title at once, then the page title and description', async () => {
  mockFetch(async () => html('Tokio docs', 'An async runtime'))
  open()
  await paste('https://docs.rs/tokio')
  expect(title()).toHaveValue('docs.rs › tokio')
  await waitFor(() => expect(title()).toHaveValue('Tokio docs'))
  expect(desc()).toHaveValue('An async runtime')
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})

test('shows a polite status while looking up', async () => {
  let done!: (r: Response) => void
  mockFetch(() => new Promise((r) => (done = r)))
  open()
  await paste('https://a.example/x')
  const s = screen.getByRole('status')
  expect(s).toHaveAttribute('aria-live', 'polite')
  await waitFor(() => expect(s).toHaveTextContent('Looking up title…'))
  await act(async () => done(html('T')))
  await waitFor(() => expect(s).toBeEmptyDOMElement())
})

test('never overwrites what the user typed', async () => {
  let done!: (r: Response) => void
  mockFetch(() => new Promise((r) => (done = r)))
  open()
  await paste('https://a.example/x')
  await userEvent.type(title(), '!')
  await waitFor(() => expect(done).toBeDefined())
  await act(async () => done(html('Page title', 'Page desc')))
  await waitFor(() => expect(desc()).toHaveValue('Page desc'))
  expect(title()).toHaveValue('a.example › x!')
})

test('a title and description typed before the URL are kept and nothing is fetched', async () => {
  const f = vi.fn(async () => html('Page title', 'Page desc'))
  vi.stubGlobal('fetch', f)
  open()
  await userEvent.type(title(), 'Mine')
  await userEvent.type(desc(), 'Mine too')
  await paste('https://a.example')
  await wait(600)
  expect(title()).toHaveValue('Mine')
  expect(desc()).toHaveValue('Mine too')
  expect(f).not.toHaveBeenCalled()
})

test('a changed URL aborts the old lookup', async () => {
  const signals: AbortSignal[] = []
  mockFetch((_u, o) => (signals.push(o.signal!), new Promise(() => {})))
  open()
  await paste('https://a.example')
  await waitFor(() => expect(signals).toHaveLength(1))
  await userEvent.type(url(), '/b')
  expect(signals[0].aborted).toBe(true)
})

test('unmount aborts the lookup', async () => {
  const signals: AbortSignal[] = []
  mockFetch((_u, o) => (signals.push(o.signal!), new Promise(() => {})))
  const { unmount } = open()
  await paste('https://a.example')
  await waitFor(() => expect(signals).toHaveLength(1))
  unmount()
  expect(signals[0].aborted).toBe(true)
})

test('offline: the fallback title stays and only the gentle nudge shows', async () => {
  mockFetch(async () => Promise.reject(new TypeError('Failed to fetch')))
  open()
  await paste('https://a.example/hello-world')
  await wait(600)
  expect(screen.getByRole('status')).toHaveTextContent(/^Next time/)
  expect(title()).toHaveValue('a.example › hello world')
  expect(desc()).toHaveValue('')
})

test('unsafe URLs start no lookup', async () => {
  const f = vi.fn(async () => html('x'))
  vi.stubGlobal('fetch', f)
  open()
  await paste('ftp://a.example/file')
  await wait(600)
  expect(f).not.toHaveBeenCalled()
  expect(title()).toHaveValue('')
})

test('with automatic lookups off, only the URL fallback is filled and nothing is fetched', async () => {
  const f = vi.fn(async () => html('Page', 'D'))
  vi.stubGlobal('fetch', f)
  setAutoLookup(false)
  open()
  await paste('https://a.example/hello')
  await wait(600)
  expect(f).not.toHaveBeenCalled()
  expect(title()).toHaveValue('a.example › hello')
  expect(screen.queryByText(/Next time/)).toBeNull()
  setAutoLookup(true)
})

const NUDGE = /Next time, use Save to Linkr/

test('the nudge shows only when the page could not be read, and the tips switch hides it', async () => {
  mockFetch(async () => html('Page', 'D'))
  const { unmount } = open()
  await paste('https://a.example/ok')
  await waitFor(() => expect(title()).toHaveValue('Page'))
  expect(screen.queryByText(NUDGE)).toBeNull()
  unmount()

  mockFetch(async () => Promise.reject(new TypeError('Failed to fetch')))
  open()
  await paste('https://a.example/blocked')
  expect(await screen.findByText(NUDGE)).toBeInTheDocument()
  expect(screen.getByRole('status')).toHaveTextContent(NUDGE)
  act(() => setTipsOff(true))
  expect(screen.queryByText(NUDGE)).toBeNull()
})

test('the reminder offers the draggable bookmarklet, persists "Don\'t show again", and is off when tips are off or the bookmarklet was used', async () => {
  const { unmount } = open()
  const link = screen.getByRole('link', { name: 'Save to Linkr' })
  expect(link.getAttribute('href')).toMatch(/^javascript:/)
  expect(screen.getByRole('link', { name: 'Set up' })).toHaveAttribute('href', '#/setup')
  await userEvent.click(screen.getByRole('button', { name: 'Don’t show again' }))
  expect(screen.queryByRole('note')).toBeNull()
  expect(localStorage.getItem(OFF_KEY)).toBe('1')
  unmount()
  reloadTips()
  open().unmount()
  expect(screen.queryByRole('note')).toBeNull()
  setTipsOff(false)
  act(() => markBookmarkletDone())
  open()
  expect(screen.queryByRole('note')).toBeNull()
})

test('editing a link shows no reminder', () => {
  render(<LinkForm linkId="l_00000001" onClose={() => {}} />)
  expect(screen.queryByRole('note')).toBeNull()
})
