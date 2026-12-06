import { describe, expect, it } from 'vitest'
import { parseNetscape } from './netscape'
import { FIXTURE } from './fixtures'

describe('parseNetscape', () => {
  const r = parseNetscape(FIXTURE)
  const bar = r.root.groups[1]
  it('builds groups', () => {
    expect(r.format).toBe('html')
    expect(r.root.groups.map((g) => g.name)).toEqual(['Unsorted', 'Bookmarks bar'])
    expect(r.root.links).toEqual([])
    expect(r.root.groups[0].links[0].title).toBe('Loose')
  })
  it('maps link fields', () => {
    expect(bar.links[0]).toEqual({
      url: 'https://doc.rust-lang.org/std/',
      title: 'Rust & std',
      desc: 'Standard library',
      tags: ['dev', 'rust'],
      short: 'rs',
      added: '2023-11-14T22:13:20.000Z',
    })
    expect(bar.links).toHaveLength(1)
  })
  it('handles empty folders', () => {
    expect(bar.groups[0]).toMatchObject({ name: 'Empty', links: [], groups: [] })
  })
  it('skips unsafe urls', () => {
    expect(r.skipped.map((s) => s.url)).toEqual(['javascript:alert(1)', 'place:sort=8'])
    expect(r.skipped[0].reason).toBe('Unsafe URL')
  })
  it('defaults empty title to url', () => {
    const x = parseNetscape('<DL><DT><A HREF="https://x.com"></A></DL>')
    expect(x.root.groups[0].links[0].title).toBe('https://x.com')
  })
  it('returns empty root without DL', () => {
    expect(parseNetscape('hello').root.groups).toEqual([])
  })
  it('keeps folders with DD descriptions', () => {
    const x = parseNetscape('<DL><DT><H3>F</H3>\n<DD>about f\n<DL><p><DT><A HREF="https://a.com">A</A></DL><p></DL>')
    expect(x.root.groups[0]).toMatchObject({ name: 'F', desc: 'about f' })
    expect(x.root.groups[0].links.map((l) => l.url)).toEqual(['https://a.com'])
  })
  it('uses next-sibling DL', () => {
    const x = parseNetscape('<DL><DT><H3>F</H3></DT><DL><DT><A HREF="https://a.com">A</A></DT></DL></DL>')
    expect(x.root.groups[0].links).toHaveLength(1)
  })
  it('maps LAST_MODIFIED and mixes folders and links', () => {
    const x = parseNetscape('<DL><DT><A HREF="https://a.com" LAST_MODIFIED="1700000000">A</A><DT><H3 LAST_MODIFIED="1700000000">F</H3><DL><DT><A HREF="https://b.com">B</A></DL><DT><A HREF="https://c.com">C</A></DL>')
    expect(x.root.groups.map((g) => g.name)).toEqual(['Unsorted', 'F'])
    expect(x.root.groups[0].links.map((l) => l.title)).toEqual(['A', 'C'])
    expect(x.root.groups[0].links[0].updated).toBe('2023-11-14T22:13:20.000Z')
    expect(x.root.groups[1].updated).toBe('2023-11-14T22:13:20.000Z')
  })
  it('keeps a small raster data: ICON, drops the rest', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo='
    const one = (icon: string) => parseNetscape(`<DL><DT><H3>G</H3><DL><DT><A HREF="https://a.test" ICON="${icon}">a</A></DL></DL>`).root.groups[0].links[0].icon
    expect(one(png)).toBe(png)
    expect(one('data:image/svg+xml;base64,PHN2Zz4=')).toBeUndefined()
    expect(one('https://a.test/f.ico')).toBeUndefined()
    expect(one('data:image/png;base64,' + 'A'.repeat(20_000))).toBeUndefined()
  })
})
