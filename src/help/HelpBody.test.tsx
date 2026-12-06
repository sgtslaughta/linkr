import { describe, expect, it } from 'vitest'
import { render } from '@testing-library/react'
import { HelpBody } from './HelpBody'

const r = (source: string) => render(<HelpBody source={source} />).container

describe('HelpBody', () => {
  it('renders raw HTML as text', () => {
    const c = r('<img src=x onerror=alert(1)>')
    expect(c.querySelector('img')).toBeNull()
    expect(c.textContent).toContain('<img src=x onerror=alert(1)>')
  })
  it('opens external links safely in a new tab', () => {
    const a = r('[GitHub](https://github.com)').querySelector('a[rel="noopener noreferrer"]')
    expect(a).not.toBeNull()
    expect(a).toHaveAttribute('target', '_blank')
    expect(a).toHaveAttribute('href', 'https://github.com')
  })
  it('drops unsafe link schemes to text', () => {
    const c = r('[x](javascript:alert(1))')
    expect(c.querySelector('a')).toBeNull()
    expect(c.textContent).toBe('x')
  })
  it('drops data: links to text', () => {
    const c = r('[y](data:text/html,hi)')
    expect(c.querySelector('a')).toBeNull()
    expect(c.textContent).toBe('y')
  })
  it('renders mailto links safely', () => {
    const a = r('[Mail](mailto:a@b.c)').querySelector('a')
    expect(a).toHaveAttribute('href', 'mailto:a@b.c')
    expect(a).toHaveAttribute('rel', 'noopener noreferrer')
  })
  it('keeps nested parentheses in URLs', () => {
    const a = r('[Wiki](https://en.wikipedia.org/wiki/Foo_(bar))').querySelector('a')
    expect(a).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Foo_(bar)')
  })
  it('renders an unclosed code fence without throwing', () => {
    const c = r('```\nkey: v')
    expect(c.querySelector('pre code')).toHaveTextContent('key: v')
  })
  it('renders numbered steps as an ordered list', () => {
    const c = r('Intro\n\n1. First\n2. Second\n\n- bullet')
    expect(c.querySelectorAll('ol li')).toHaveLength(2)
    expect(c.querySelectorAll('ul li')).toHaveLength(1)
  })
  it('keeps help links in-app', () => {
    const a = r('[Views](#/help/views)').querySelector('a')
    expect(a).toHaveAttribute('href', '#/help/views')
    expect(a).not.toHaveAttribute('target')
  })
  it('renders headings, lists, inline code and fences', () => {
    const c = r('## Title\n\nSome `code` here.\n\n- one\n- two\n\n```\nkey: <b>v</b>\n```')
    expect(c.querySelector('h2')).toHaveTextContent('Title')
    expect(c.querySelector('p code')).toHaveTextContent('code')
    expect(c.querySelectorAll('li')).toHaveLength(2)
    expect(c.querySelector('pre code')).toHaveTextContent('key: <b>v</b>')
    expect(c.querySelector('b')).toBeNull()
  })
})
