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
  await userEvent.type(title(), 'Mine')
  await waitFor(() => expect(done).toBeDefined())
  await act(async () => done(html('Page title', 'Page desc')))
  await waitFor(() => expect(desc()).toHaveValue('Page desc'))
  expect(title()).toHaveValue('Mine')
})

test('typing into an auto-filled title replaces it; once typed, the text is the user\'s and keys add to it', async () => {
  mockFetch(async () => html('Page title'))
  open()
  await paste('https://a.example/x')
  await waitFor(() => expect(title()).toHaveValue('Page title'))
  await userEvent.type(title(), 'Docs')
  expect(title()).toHaveValue('Docs')
  await userEvent.type(title(), ' home')
  expect(title()).toHaveValue('Docs home')
})

test('an auto-filled title shows selected on focus; a paste replaces it; a moved caret is the user\'s', async () => {
  mockFetch(async () => new Response('', { status: 404 }))
  open()
  await paste('https://a.example/x')
  const t = title() as HTMLInputElement
  expect(t).toHaveValue('a.example › x')
  const all = () => [t.selectionStart, t.selectionEnd]
  await userEvent.click(t)
  expect(all()).toEqual([0, t.value.length]) // visibly selected, so a screen reader reads it as selected
  await userEvent.paste('Pasted')
  expect(t).toHaveValue('Pasted')
  await userEvent.click(desc())
  await userEvent.click(t)
  expect(all()).toEqual([6, 6]) // the user's now: a click leaves the caret where it lands
})

test('focused by keyboard, the auto-filled title shows selected; a click then places the caret', async () => {
  mockFetch(async () => new Response('', { status: 404 }))
  open()
  await paste('https://a.example/x')
  const t = title() as HTMLInputElement
  act(() => t.focus()) // as Tab does
  const n = t.value.length
  expect([t.selectionStart, t.selectionEnd]).toEqual([0, n])
  await userEvent.click(t)
  expect([t.selectionStart, t.selectionEnd]).toEqual([n, n])
})

test('typing after moving the caret makes the auto-filled title the user\'s', async () => {
  let done!: (r: Response) => void
  mockFetch(() => new Promise((r) => (done = r)))
  open()
  await paste('https://a.example/x')
  const t = title() as HTMLInputElement
  await userEvent.click(t)
  await userEvent.keyboard('{End}!')
  expect(t).toHaveValue('a.example › x!')
  await waitFor(() => expect(done).toBeDefined())
  await act(async () => done(html('Page title')))
  expect(t).toHaveValue('a.example › x!') // the user's now
})

test('the page title arriving while the title field has focus shows selected', async () => {
  let done!: (r: Response) => void
  mockFetch(() => new Promise((r) => (done = r)))
  open()
  await paste('https://a.example/x')
  const t = title() as HTMLInputElement
  await userEvent.click(t)
  await waitFor(() => expect(done).toBeDefined())
  await act(async () => done(html('Page title')))
  await waitFor(() => expect(t).toHaveValue('Page title'))
  expect([t.selectionStart, t.selectionEnd]).toEqual([0, 10])
  await userEvent.keyboard('Mine')
  expect(t).toHaveValue('Mine')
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

test('a typed URL follows redirects; an outside draft does not, and one with a query string is not looked up', async () => {
  const f = vi.fn<(u: string, o: RequestInit) => Promise<Response>>(async () => html('Page'))
  vi.stubGlobal('fetch', f)
  const { unmount } = open()
  await paste('https://a.example/typed')
  await waitFor(() => expect(f).toHaveBeenCalled())
  expect(f.mock.calls[0][1].redirect).toBe('follow')
  unmount()
  f.mockClear()
  const { unmount: u2 } = render(<LinkForm groupId={GROUP} initial={{ url: 'https://a.example/shared' }} onClose={() => {}} />)
  await waitFor(() => expect(f).toHaveBeenCalled())
  expect(f.mock.calls[0][1].redirect).toBe('manual')
  u2()
  f.mockClear()
  render(<LinkForm groupId={GROUP} initial={{ url: 'https://a.example/run?job=1' }} onClose={() => {}} />)
  await wait(600)
  expect(f).not.toHaveBeenCalled()
  expect(title()).toHaveValue('a.example › run')
})

test('clearing the URL clears an auto-filled title but not a typed one', async () => {
  mockFetch(() => new Promise(() => {}))
  open()
  await paste('https://a.example/x')
  expect(title()).toHaveValue('a.example › x')
  await userEvent.clear(url())
  expect(title()).toHaveValue('')
  await paste('https://a.example/y')
  await userEvent.type(title(), 'Mine')
  await userEvent.clear(url())
  expect(title()).toHaveValue('Mine')
})

test('a cancelled lookup stops saying it is looking', async () => {
  mockFetch(() => new Promise(() => {}))
  open()
  await paste('https://a.example/x')
  await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Looking up'))
  await userEvent.clear(url())
  expect(screen.getByRole('status')).toBeEmptyDOMElement()
})
