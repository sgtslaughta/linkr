import { afterEach, expect, test, vi } from 'vitest'
import { bookmarkletSource } from './bookmarklet'

const APP = 'https://u.example/linkr/'
const code = (src: string) => decodeURIComponent(src.slice('javascript:'.length))
const abs = (p: string) => new URL(p, location.href).href

/** Fake Image: loads (or fails) on the next tick and records its src and crossOrigin. */
function stubImage(result: 'load' | 'error' | 'never') {
  const imgs: { src: string; crossOrigin?: string }[] = []
  vi.stubGlobal('Image', class {
    onload?: () => void
    onerror?: () => void
    crossOrigin?: string
    set src(v: string) {
      imgs.push({ src: v, crossOrigin: this.crossOrigin })
      if (result !== 'never') setTimeout(() => (result === 'load' ? this.onload : this.onerror)?.())
    }
  })
  return imgs
}
function stubCanvas(dataUrl: string | Error) {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage() {} } as never)
  vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(() => {
    if (dataUrl instanceof Error) throw dataUrl
    return dataUrl
  })
}
/** Runs the bookmarklet; the blank tab must open synchronously, inside the click. */
function start() {
  const win = { opener: {} as unknown, location: { href: '' } }
  const open = vi.fn<(u: string, t: string) => object>(() => win)
  vi.stubGlobal('open', open)
  new Function(code(bookmarkletSource(APP)))()
  expect(open).toHaveBeenCalledTimes(1)
  expect(open).toHaveBeenCalledWith('', '_blank')
  return { win, open }
}
const params = (u: string) => {
  expect(u.startsWith(`${APP}#/add?`)).toBe(true)
  return new URLSearchParams(u.slice(u.indexOf('#/add?') + 6))
}
async function run(): Promise<URLSearchParams> {
  const { win, open } = start()
  await vi.waitFor(() => expect(win.location.href).not.toBe(''))
  expect(win.opener).toBeNull()
  expect(open).toHaveBeenCalledTimes(1)
  return params(win.location.href)
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  document.head.innerHTML = ''
})

test('is a javascript: URL holding valid code, small enough to bookmark', () => {
  const src = bookmarkletSource(APP)
  expect(src.startsWith('javascript:')).toBe(true)
  expect(() => new Function(code(src))).not.toThrow()
  expect(src.length).toBeLessThan(2048)
})

test('the app URL is embedded as a JSON string, never raw code', () => {
  const app = 'https://x.example/"+alert(1)+"/'
  expect(code(bookmarkletSource(app))).toContain(JSON.stringify(app))
})

test('opens a blank tab at once, then points it at the add route with a captured data: icon', async () => {
  document.head.innerHTML =
    '<meta name="description" content="D"><meta property="og:image" content="/img.png"><link rel="icon" href="/f.ico">'
  document.title = 'Page' // after innerHTML, which would drop the <title>
  const imgs = stubImage('load')
  stubCanvas('data:image/png;base64,iVBORw0KGgo=')
  const p = await run()
  expect(imgs).toEqual([{ src: abs('/f.ico'), crossOrigin: 'anonymous' }])
  expect(p.get('title')).toBe('Page')
  expect(p.get('desc')).toBe('D')
  expect(p.get('preview')).toBe(abs('/img.png'))
  expect(p.get('icon')).toBe('data:image/png;base64,iVBORw0KGgo=')
  expect(p.get('url')).toBe(location.href)
})

test('without a link rel=icon it loads /favicon.ico', async () => {
  const imgs = stubImage('load')
  stubCanvas('data:image/png;base64,AAAA')
  await run()
  expect(imgs.map((i) => i.src)).toEqual([abs('/favicon.ico')])
})

test('a tainted canvas passes the icon URL instead', async () => {
  document.head.innerHTML = '<link rel="icon" href="https://cdn.other.test/f.png">'
  stubImage('load')
  stubCanvas(new DOMException('tainted', 'SecurityError'))
  expect((await run()).get('icon')).toBe('https://cdn.other.test/f.png')
})

test('an oversized capture passes the icon URL instead', async () => {
  document.head.innerHTML = '<link rel="icon" href="/f.ico">'
  stubImage('load')
  stubCanvas('data:image/png;base64,' + 'A'.repeat(12_000))
  expect((await run()).get('icon')).toBe(abs('/f.ico'))
})

test('a failed load passes the icon URL', async () => {
  document.head.innerHTML = '<link rel="icon" href="/f.ico">'
  stubImage('error')
  expect((await run()).get('icon')).toBe(abs('/f.ico'))
})

test('an icon that never loads still opens Linkr after about 1s', () => {
  document.head.innerHTML = '<link rel="icon" href="/f.ico">'
  stubImage('never')
  vi.useFakeTimers()
  const { win } = start()
  vi.advanceTimersByTime(900)
  expect(win.location.href).toBe('')
  vi.advanceTimersByTime(200)
  expect(params(win.location.href).get('icon')).toBe(abs('/f.ico'))
})

test('with no http(s) icon there is no wait', () => {
  const imgs = stubImage('never')
  vi.stubGlobal('location', { href: 'file:///home/me/page.html' })
  const { win } = start()
  expect(imgs).toEqual([])
  expect(params(win.location.href).get('icon')).toBe('')
})

test.each([
  ['blocked', null],
  ['closed by the user', { closed: true, opener: {}, location: { href: '' } }],
])('if the blank tab was %s, the page itself navigates to Linkr', (_, w) => {
  const page = { href: 'https://site.test/p' }
  vi.stubGlobal('location', page)
  vi.stubGlobal('open', vi.fn(() => w))
  stubImage('never')
  vi.useFakeTimers()
  new Function(code(bookmarkletSource(APP)))()
  vi.advanceTimersByTime(1100)
  expect(params(page.href).get('url')).toBe('https://site.test/p')
  if (w) expect(w.location.href).toBe('')
})

test('drops non-http images and caps title and description', async () => {
  document.head.innerHTML = `<meta name="description" content="${'d'.repeat(1500)}"><meta property="og:image" content="data:image/png;base64,AAAA"><link rel="icon" href="javascript:alert(1)">`
  document.title = 't'.repeat(400)
  const imgs = stubImage('error')
  const p = await run()
  expect(imgs.map((i) => i.src)).toEqual([abs('/favicon.ico')]) // the javascript: icon is never loaded
  expect(p.get('preview')).toBe('')
  expect(p.get('title')).toHaveLength(300)
  expect(p.get('desc')).toHaveLength(1000)
})
