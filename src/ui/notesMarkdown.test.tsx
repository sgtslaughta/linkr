import { fireEvent, render } from '@testing-library/react'
import { afterEach, describe, expect, test, vi } from 'vitest'
import { Markdown } from './Markdown'
import { parseNotes } from './notesMarkdown'
import { notesSnippet } from './views/cardText'

const html = (md: string) => render(<Markdown text={md} />).container

afterEach(() => vi.restoreAllMocks())

describe('notes markdown: tokens', () => {
  test('paragraphs split on blank lines; single newlines are line breaks', () => {
    const c = html('one\ntwo\n\nthree')
    const ps = c.querySelectorAll('p')
    expect(ps).toHaveLength(2)
    expect(ps[0].querySelector('br')).not.toBeNull()
    expect(ps[0]).toHaveTextContent('onetwo')
    expect(ps[1]).toHaveTextContent('three')
  })
  test('`code`, **bold**, *em*', () => {
    const c = html('a `x < y` **b** *c*')
    expect(c.querySelector('code')).toHaveTextContent('x < y')
    expect(c.querySelector('strong')).toHaveTextContent('b')
    expect(c.querySelector('em')).toHaveTextContent('c')
  })
  test('code keeps markers literal; bold may hold em and code', () => {
    const c = html('`**not bold**` **a *b* `c`**')
    expect(c.querySelector('code')).toHaveTextContent('**not bold**')
    const s = c.querySelector('strong')!
    expect(s.querySelector('em')).toHaveTextContent('b')
    expect(s.querySelector('code')).toHaveTextContent('c')
  })
  test('bullet and numbered lists', () => {
    const c = html('- a\n* b\n+ **c**\n\n3. x\n4) y')
    expect([...c.querySelectorAll('ul > li')].map((l) => l.textContent)).toEqual(['a', 'b', 'c'])
    expect(c.querySelector('ul strong')).toHaveTextContent('c')
    const ol = c.querySelector('ol')!
    expect(ol.getAttribute('start')).toBe('3')
    expect([...ol.querySelectorAll('li')].map((l) => l.textContent)).toEqual(['x', 'y'])
  })
  test('[text](url) and bare URLs become links opened through openLink', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const c = html('see [docs](https://x.test/d) or https://y.test/a_(b). Done')
    const [a, b] = c.querySelectorAll('a')
    expect(a).toHaveTextContent('docs')
    expect(a.getAttribute('href')).toBe('https://x.test/d')
    expect(a.getAttribute('rel')).toBe('noopener noreferrer')
    expect(a.getAttribute('target')).toBe('_blank')
    expect(b.getAttribute('href')).toBe('https://y.test/a_(b)')
    expect(c).toHaveTextContent('https://y.test/a_(b). Done')
    fireEvent.click(a)
    expect(open).toHaveBeenCalledWith('https://x.test/d', '_blank', 'noopener,noreferrer')
  })
  test('link URLs may hold balanced parentheses', () => {
    const c = html('[a](https://x.test/a_(b)) and [c](https://x.test/c)')
    const [a, b] = c.querySelectorAll('a')
    expect(a.getAttribute('href')).toBe('https://x.test/a_(b)')
    expect(b.getAttribute('href')).toBe('https://x.test/c')
    expect(c.textContent).toBe('a and c')
  })
  test('a bare address that is not a valid URL stays text', () => {
    const c = html('see http://[bad and https://ok.test')
    expect([...c.querySelectorAll('a')].map((a) => a.getAttribute('href'))).toEqual(['https://ok.test'])
    expect(c).toHaveTextContent('see http://[bad and https://ok.test')
  })
  test('headings, quotes and html stay literal text', () => {
    const c = html('# Title\n> quote\n<b>hi</b>')
    expect(c.querySelector('h1, blockquote, b')).toBeNull()
    expect(c.textContent).toBe('# Title> quote<b>hi</b>')
  })
})

describe('notes markdown: safety', () => {
  test('<script> and <img onerror> are text, never elements', () => {
    const c = html('<script>alert(1)</script>\n<img src=x onerror=alert(1)>')
    expect(c.querySelector('script, img')).toBeNull()
    expect(c).toHaveTextContent('<script>alert(1)</script><img src=x onerror=alert(1)>')
  })
  test('javascript:, data: and vbscript: links stay literal text', () => {
    for (const u of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'data:text/html,<script>x</script>', 'vbscript:x']) {
      const c = html(`[click](${u})`)
      expect(c.querySelector('a'), u).toBeNull()
      expect(c.textContent, u).toBe(`[click](${u})`)
    }
    expect(html('javascript:alert(1) data:text/html,x').querySelector('a')).toBeNull()
  })
  test('unclosed and nested markers stay text and keep every character', () => {
    for (const md of ['**open', '*open', '`open', '[open', '[a](', '[a](https://x.test', '[a]x(https://x.test)', 'a ** b', '](', '*'])
      expect(html(md).textContent, md).toBe(md)
    const nested = html('**a *b** c* ***x**')
    expect(nested.querySelector('strong')).not.toBeNull()
    expect(nested.querySelector('script, img, a')).toBeNull()
    expect(html('[a [b](https://x.test)').querySelector('a')).toHaveTextContent('b')
  })
})

describe('notes markdown: performance', () => {
  const PATHOLOGICAL = [
    '['.repeat(10_000),
    '[a]('.repeat(2_500),
    '*'.repeat(10_000),
    '**a'.repeat(3_333),
    '`'.repeat(10_001),
    '*a'.repeat(5_000),
    'http://'.repeat(1_400),
    'h'.repeat(10_000),
    '- '.repeat(5_000),
    '1. \n'.repeat(2_500),
    '\n'.repeat(10_000),
    '](['.repeat(3_333),
    '[](('.repeat(2_500),
    '[a](x('.repeat(1_600),
  ]
  test.each(PATHOLOGICAL.map((s, i) => [i, s]))('pathological input %i parses in under 200ms (load-tolerant; linear growth below is the real guard)', (_, md) => {
    parseNotes(md) // warm
    const t = performance.now()
    parseNotes(md)
    expect(performance.now() - t).toBeLessThan(200)
  })
  test.each(PATHOLOGICAL.concat(['![a]('.repeat(2_000), '<'.repeat(10_000), '```'.repeat(3_333)]).map((s, i) => [i, s]))('card snippet of pathological input %i takes under 200ms', (_, md) => {
    const t = performance.now()
    notesSnippet(md)
    expect(performance.now() - t).toBeLessThan(200)
  })
  test('time grows linearly, not quadratically', () => {
    const time = (n: number) => {
      const md = '[a](*`'.repeat(n)
      parseNotes(md)
      const t = performance.now()
      for (let i = 0; i < 5; i++) parseNotes(md)
      return performance.now() - t
    }
    time(2_000)
    expect(time(20_000)).toBeLessThan(time(2_000) * 40 + 20)
  })
})
