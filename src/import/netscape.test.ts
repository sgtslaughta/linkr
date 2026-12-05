import { describe, expect, it } from 'vitest'
import { parseNetscape } from './netscape'

export const FIXTURE = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE><H1>Bookmarks</H1>
<DL><p>
 <DT><H3 ADD_DATE="1700000000" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
 <DL><p>
  <DT><A HREF="https://doc.rust-lang.org/std/" ADD_DATE="1700000000" TAGS="dev, rust" SHORTCUTURL="rs">Rust &amp; std</A>
  <DD>Standard library
  <DT><H3>Empty</H3>
  <DL><p></DL><p>
  <DT><A HREF="javascript:alert(1)">bad</A>
  <DT><A HREF="place:sort=8">recent</A>
  <HR>
 </DL><p>
 <DT><A HREF="https://example.com">Loose</A>
</DL><p>
`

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
})
