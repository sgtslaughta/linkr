import { describe, expect, it, vi } from 'vitest'
import type { Collection, Group, Link } from '../model/types'
import { emptyCollection } from '../model/types'
import { downloadText, exportFileName } from './download'
import { toJson, toNetscape } from './netscape'
import { parseNetscape } from '../import/netscape'

const T = '2026-01-01T00:00:00.000Z'
const link = (o: Partial<Link>): Link => ({ id: 'l', url: 'https://a.test', title: 'A', added: T, updated: T, ...o })
const group = (o: Partial<Group>): Group => ({ id: 'g', name: 'G', added: T, updated: T, links: [], groups: [], ...o })
const fixture = (): Group[] => [
  group({
    name: 'Dev',
    links: [link({ id: 'r', url: 'https://rust-lang.org', title: 'rust', short: 'rs', tags: ['dev', 'rust'], desc: 'Std' })],
    groups: [group({ id: 's', name: 'Sub', links: [link({ id: 'a', title: 'a' })] })],
  }),
]

describe('toNetscape', () => {
  it('starts with the header and has groups', () => {
    const out = toNetscape(fixture())
    expect(out.startsWith(
      '<!DOCTYPE NETSCAPE-Bookmark-file-1>\n' +
        '<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->\n' +
        '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">\n' +
        '<TITLE>Bookmarks</TITLE>\n<H1>Bookmarks</H1>\n<DL><p>\n',
    )).toBe(true)
    expect(out).toContain('<DT><H3')
    expect(out).toContain('TAGS="dev,rust"')
    expect(out).toContain('SHORTCUTURL="rs"')
    expect(out).toContain('<DD>Std')
    expect(out).toContain('ADD_DATE="1767225600"')
    expect(out.indexOf('>rust</A>')).toBeLessThan(out.indexOf('>Sub</H3>'))
  })
  it('escapes text and attributes', () => {
    const out = toNetscape([group({ name: 'x<y', links: [link({ title: 'A <b> & "q"', url: 'https://a.test/?a="1"&b=<2>', desc: '<i>' })] })])
    expect(out).toContain('A &lt;b&gt; &amp; &quot;q&quot;')
    expect(out).toContain('HREF="https://a.test/?a=&quot;1&quot;&amp;b=&lt;2&gt;"')
    expect(out).toContain('x&lt;y')
    expect(out).not.toContain('<b>')
    expect(out).not.toContain('<i>')
  })
  it('omits invalid dates', () => {
    expect(toNetscape([group({ added: 'nope' })])).toContain('<H3 LAST_MODIFIED=')
  })
  it('round-trips through parseNetscape', () => {
    const { root, skipped } = parseNetscape(toNetscape(fixture()))
    expect(skipped).toEqual([])
    const [dev] = root.groups
    expect(dev).toMatchObject({ name: 'Dev', added: T })
    expect(dev.links).toEqual([expect.objectContaining({ url: 'https://rust-lang.org', title: 'rust', short: 'rs', tags: ['dev', 'rust'], desc: 'Std', added: T })])
    expect(dev.groups[0]).toMatchObject({ name: 'Sub', links: [expect.objectContaining({ url: 'https://a.test', title: 'a' })] })
  })
})

describe('toJson', () => {
  it('keeps key order and content', () => {
    const c: Collection = { ...emptyCollection(), groups: fixture(), extra: 1 }
    const out = toJson(c)
    expect(JSON.parse(out)).toEqual(c)
    expect(Object.keys(JSON.parse(out))).toEqual(['version', 'settings', 'groups', 'trash', 'extra'])
    expect(out).toContain('\n  "version"')
  })
})

describe('download', () => {
  it('names files by UTC date', () => {
    expect(exportFileName('yaml', new Date('2026-12-05T23:00:00Z'))).toBe('linkr-2026-12-05.yaml')
  })
  it('clicks a temporary anchor and revokes the url', () => {
    URL.createObjectURL = vi.fn(() => 'blob:x')
    URL.revokeObjectURL = vi.fn()
    let name = ''
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      name = this.download
    })
    downloadText('f.json', '{}', 'application/json')
    expect(click).toHaveBeenCalledTimes(1)
    expect(name).toBe('f.json')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x')
  })
})
