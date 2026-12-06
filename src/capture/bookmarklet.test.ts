import { afterEach, expect, test, vi } from 'vitest'
import { bookmarkletSource } from './bookmarklet'

const APP = 'https://u.example/linkr/'
const code = (src: string) => decodeURIComponent(src.slice('javascript:'.length))

afterEach(() => {
  vi.unstubAllGlobals()
  document.head.innerHTML = ''
})

test('is a javascript: URL holding valid code', () => {
  const src = bookmarkletSource(APP)
  expect(src.startsWith('javascript:')).toBe(true)
  expect(() => new Function(code(src))).not.toThrow()
})

test('the app URL is embedded as a JSON string, never raw code', () => {
  const app = 'https://x.example/"+alert(1)+"/'
  expect(code(bookmarkletSource(app))).toContain(JSON.stringify(app))
})

test('opens the add route with the page details in the hash only', () => {
  document.head.innerHTML =
    '<meta name="description" content="D"><meta property="og:image" content="/img.png"><link rel="icon" href="/f.ico">'
  document.title = 'Page' // after innerHTML, which would drop the <title>
  const open = vi.fn<(u: string) => object>(() => ({}))
  vi.stubGlobal('open', open)
  new Function(code(bookmarkletSource(APP)))()
  expect(open).toHaveBeenCalledTimes(1)
  const u = String(open.mock.calls[0][0])
  expect(u.startsWith(`${APP}#/add?`)).toBe(true)
  const p = new URLSearchParams(u.slice(u.indexOf('#/add?') + 6))
  expect(p.get('title')).toBe('Page')
  expect(p.get('desc')).toBe('D')
  expect(p.get('preview')).toBe(new URL('/img.png', location.href).href)
  expect(p.get('icon')).toBe(new URL('/f.ico', location.href).href)
  expect(p.get('url')).toBe(location.href)
})

test('drops non-http images and caps title and description', () => {
  document.head.innerHTML = `<meta name="description" content="${'d'.repeat(1500)}"><meta property="og:image" content="data:image/png;base64,AAAA"><link rel="icon" href="javascript:alert(1)">`
  document.title = 't'.repeat(400)
  const open = vi.fn<(u: string) => object>(() => ({}))
  vi.stubGlobal('open', open)
  new Function(code(bookmarkletSource(APP)))()
  const u = String(open.mock.calls[0][0])
  const p = new URLSearchParams(u.slice(u.indexOf('#/add?') + 6))
  expect(p.get('preview')).toBe('')
  expect(p.get('icon')).toBe('')
  expect(p.get('title')).toHaveLength(300)
  expect(p.get('desc')).toHaveLength(1000)
})
