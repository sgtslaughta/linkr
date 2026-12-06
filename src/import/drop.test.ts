import { expect, test } from 'vitest'
import { acceptsDrop, MAX_DROP, readDrop, readPaste } from './drop'

const dt = (data: Record<string, string>, files: File[] = []) =>
  ({
    types: [...(files.length ? ['Files'] : []), ...Object.keys(data)],
    getData: (t: string) => data[t] ?? '',
    files,
  }) as unknown as DataTransfer

test('acceptsDrop only takes files and urls', () => {
  expect(acceptsDrop(['Files'])).toBe(true)
  expect(acceptsDrop(['text/uri-list'])).toBe(true)
  expect(acceptsDrop(['text/plain'])).toBe(true)
  expect(acceptsDrop(['text/html'])).toBe(false)
  expect(acceptsDrop([])).toBe(false)
})

test('text/x-moz-url gives urls with titles', async () => {
  expect(await readDrop(dt({ 'text/x-moz-url': 'https://a.com\nA\nhttps://b.com\nB' }))).toEqual({
    kind: 'urls',
    items: [{ url: 'https://a.com', title: 'A' }, { url: 'https://b.com', title: 'B' }],
  })
})

test('text/uri-list skips comments and unsafe urls', async () => {
  expect(await readDrop(dt({ 'text/uri-list': '#c\nhttps://a.com\njavascript:x' }))).toEqual({ kind: 'urls', items: [{ url: 'https://a.com' }] })
})

test('a bookmarks file wins over text', async () => {
  const f = new File(['<!DOCTYPE NETSCAPE-Bookmark-file-1>'], 'b.html')
  const r = await readDrop(dt({ 'text/plain': 'https://a.com' }, [new File(['x'], 'a.png'), f]))
  expect(r).toEqual({ kind: 'file', name: 'b.html', text: '<!DOCTYPE NETSCAPE-Bookmark-file-1>', many: true })
})

test('text/plain picks out http urls', async () => {
  expect(await readDrop(dt({ 'text/plain': 'see https://a.com now' }))).toEqual({ kind: 'urls', items: [{ url: 'https://a.com' }] })
})

test('nothing usable gives null', async () => {
  expect(await readDrop(dt({ 'text/plain': 'no links here' }))).toBeNull()
  expect(await readDrop(dt({}, [new File(['x'], 'a.png')]))).toBeNull()
})

test('readPaste takes urls only', () => {
  expect(readPaste('javascript:alert(1)')).toBeNull()
  expect(readPaste('https://a.com\nhttps://b.com')).toEqual({ kind: 'urls', items: [{ url: 'https://a.com' }, { url: 'https://b.com' }] })
})

test('plain text drops trailing punctuation but keeps balanced parens', () => {
  expect(readPaste('(see https://a.com/x.) and <https://en.wikipedia.org/wiki/Foo_(bar)>, "https://b.com/";')).toEqual({
    kind: 'urls',
    items: [{ url: 'https://a.com/x' }, { url: 'https://en.wikipedia.org/wiki/Foo_(bar)' }, { url: 'https://b.com/' }],
  })
})

test('at most MAX_DROP urls, titles cut to MAX_DROP characters', async () => {
  const many = readPaste(Array.from({ length: 600 }, (_, i) => `https://a.com/${i}`).join(' '))
  expect(many).toMatchObject({ kind: 'urls', truncated: true })
  expect(many?.kind === 'urls' && many.items).toHaveLength(MAX_DROP)
  const r = await readDrop(dt({ 'text/x-moz-url': `https://a.com\n${'t'.repeat(900)}` }))
  expect(r?.kind === 'urls' && r.items[0].title).toHaveLength(MAX_DROP)
})
