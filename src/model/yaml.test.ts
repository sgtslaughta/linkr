import { describe, expect, it } from 'vitest'
import { parseCollection, serializeCollection } from './yaml'
import { DEFAULT_SETTINGS, emptyCollection, FORMAT_VERSION, type Collection } from './types'

function ok(text: string) {
  const r = parseCollection(text)
  if (!r.ok) throw new Error(r.error)
  return r
}

const T = '2026-01-01T00:00:00.000Z'
const link = (id: string, url: string, extra = {}) => ({ id, url, title: id, added: T, updated: T, ...extra })

describe('parseCollection', () => {
  it('parses empty text to defaults', () => {
    const r = ok('')
    expect(r.collection.groups).toEqual([])
    expect(r.collection.trash).toEqual([])
    expect(r.collection.settings).toEqual(DEFAULT_SETTINGS)
    expect(r.readOnly).toBe(false)
  })

  it('reports syntax errors with line', () => {
    const r = parseCollection('groups: [ {name: A')
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('line')
  })

  it('regenerates duplicate ids', () => {
    const r = ok('groups:\n- id: g_aaaaaaaa\n  name: G\n  links:\n  - {id: x, url: "https://a.com", title: a}\n  - {id: x, url: "https://b.com", title: b}\n')
    const [a, b] = r.collection.groups[0].links
    expect(a.id).toBe('x')
    expect(b.id).not.toBe('x')
    expect(r.issues).toHaveLength(1)
  })

  it("renames ids with '@' (drag ids reserve it for a view's copy of an item)", () => {
    const r = ok('groups:\n- id: "pinned@start"\n  name: G\n  links:\n  - {id: "x@pin", url: "https://a.com", title: a}\n')
    const g = r.collection.groups[0]
    expect(g.id).not.toContain('@')
    expect(g.links[0].id).not.toContain('@')
    expect(r.issues.map((i) => i.message)).toEqual(['Id "pinned@start" has an @', 'Id "x@pin" has an @'])
  })

  it('drops unsafe urls', () => {
    const r = ok('groups:\n- name: G\n  links:\n  - {id: a, url: "javascript:alert(1)", title: a}\n')
    expect(r.collection.groups[0].links).toHaveLength(0)
    expect(r.issues.map((i) => i.message)).toContain('Unsafe URL removed')
  })

  it('keeps duplicate shortnames with issue', () => {
    const r = ok('groups:\n- name: G\n  links:\n  - {id: a, url: "https://a.com", title: a, short: gh}\n  - {id: b, url: "https://b.com", title: b, short: gh}\n')
    expect(r.collection.groups[0].links).toHaveLength(2)
    expect(r.issues.map((i) => i.message)).toContain('Duplicate shortname "gh"')
  })

  it('flags newer versions read-only', () => {
    expect(ok(`version: ${FORMAT_VERSION + 1}\n`).readOnly).toBe(true)
    expect(ok(`version: ${FORMAT_VERSION}\n`).readOnly).toBe(false)
  })

  it('fills missing timestamps and ids', () => {
    const g = ok('groups:\n- name: G\n').collection.groups[0]
    expect(g.id).toMatch(/^g_/)
    expect(Date.parse(g.added)).not.toBeNaN()
  })
})

describe('fix round 1', () => {
  const msgs = (r: ReturnType<typeof ok>) => r.issues.map((i) => i.message)
  const L = (extra: string) => `groups:\n- name: G\n  links:\n  - {id: a, url: "https://a.com", title: a, ${extra}}\n`
  it('coerces scalars', () => {
    const r = ok('groups:\n- name: 2024\n  links:\n  - {id: a, url: "https://a.com", title: true}\n')
    expect(r.collection.groups[0].name).toBe('2024')
    expect(r.collection.groups[0].links[0].title).toBe('true')
  })
  it('reports dropped groups and trash entries', () => {
    expect(msgs(ok('groups: [5]\n'))).toContain('Invalid group removed')
    expect(msgs(ok('trash: [5, {from: x}]\n')).filter((m) => m === 'Invalid trash entry removed')).toHaveLength(2)
  })
  it('validates trash item with url and links', () => {
    const r = ok('trash:\n- item: {url: "javascript:x", links: []}\n  from: g\n')
    expect(r.collection.trash).toHaveLength(0)
    expect(msgs(r)).toContain('Unsafe URL removed')
  })
  it('validates preview', () => {
    const r = ok(L('preview: "ftp://x.com/a.png"'))
    expect(r.collection.groups[0].links[0].preview).toBeUndefined()
    expect(msgs(r)).toContain('Unsafe preview removed')
    expect(ok(L('preview: "https://x.com/a.png"')).collection.groups[0].links[0].preview).toBe('https://x.com/a.png')
  })
  it('validates icon', () => {
    for (const i of ['javascript:alert(1)', 'data:image/svg+xml;base64,AA', 'ftp://x.com/i.png', 'waytoolongtext', 'logos:<svg>', 'fun:a b']) {
      const r = ok(L(`icon: "${i}"`))
      expect(r.collection.groups[0].links[0].icon).toBeUndefined()
      expect(msgs(r)).toContain('Unsafe icon removed')
    }
    for (const i of ['lucide:book', 'simple:github', 'mono:github', 'logos:github-icon', 'fun:fire', 'https://a.com/i.png', 'data:image/png;base64,AA', '📚']) {
      expect(ok(L(`icon: "${i}"`)).collection.groups[0].links[0].icon).toBe(i)
    }
  })
  it('validates group and type icons', () => {
    const g = ok('groups:\n- {name: G, icon: "javascript:x"}\n')
    expect(g.collection.groups[0].icon).toBeUndefined()
    expect(msgs(g)).toContain('Unsafe icon removed')
    const t = ok('settings:\n  types:\n  - {id: a, name: A, icon: "data:image/svg+xml,<svg/>"}\n')
    expect(t.collection.settings.types[0].icon).toBeUndefined()
    expect(msgs(t)).toContain('Unsafe icon removed')
  })
  it('coerces a malformed smart list', () => {
    expect(ok('settings: {smart: null}\n').collection.settings.smart).toEqual([])
    expect(ok('settings: {smart: {}}\n').collection.settings.smart).toEqual([])
    const r = ok('settings:\n  smart:\n  - {id: s_1, name: Dev, query: "tag:dev"}\n  - {name: Bad, query: [1]}\n  - {query: "x"}\n  - {name: NoId, query: "is:pinned"}\n  - 7\n')
    const smart = r.collection.settings.smart
    expect(smart.map((s) => s.name)).toEqual(['Dev', 'NoId'])
    expect(smart[1].id).toMatch(/^s_/)
    expect(r.issues.map((i) => i.path)).toEqual(['settings.smart[1]', 'settings.smart[2]', 'settings.smart[4]'])
  })
  it('validates iconService', () => {
    const r = ok('settings: {iconService: evil}\n')
    expect(r.collection.settings.iconService).toBe('direct')
    expect(r.issues).toEqual([{ path: 'settings.iconService', message: 'Invalid iconService, using direct' }])
  })
  it('iconService defaults to direct; an explicit choice in a v2 file is kept', () => {
    expect(ok('groups: []\n').collection.settings.iconService).toBe('direct')
    for (const v of ['direct', 'duckduckgo', 'google', 'none'])
      expect(ok(`version: 2\nsettings: {iconService: ${v}}\n`).collection.settings.iconService).toBe(v)
  })
  it('migrates v1 files: their duckduckgo was the written-out old default, not a choice', () => {
    for (const head of ['version: 1\n', '']) {
      const r = ok(`${head}settings: {iconService: duckduckgo}\n`)
      expect(r.collection.settings.iconService).toBe('direct')
      expect(r.collection.version).toBe(FORMAT_VERSION)
      expect(r.readOnly).toBe(false)
      expect(r.issues).toEqual([{ path: 'settings.iconService', message: 'iconService duckduckgo changed to direct, the new airgap-safe default. Set it again to keep it.' }])
    }
    expect(ok('version: 1\nsettings: {iconService: google}\n').collection.settings.iconService).toBe('google')
  })
  it('a non-finite version counts as 1', () => {
    for (const v of ['.nan', '.inf', '"2"']) {
      const r = ok(`version: ${v}\nsettings: {iconService: duckduckgo}\n`)
      expect(r.collection.version).toBe(FORMAT_VERSION)
      expect(r.readOnly).toBe(false)
      expect(r.collection.settings.iconService).toBe('direct')
    }
  })
  it('files newer than FORMAT_VERSION stay read-only and unmigrated', () => {
    const r = ok(`version: ${FORMAT_VERSION + 1}\nsettings: {iconService: duckduckgo}\n`)
    expect(r.readOnly).toBe(true)
    expect(r.collection.version).toBe(FORMAT_VERSION + 1)
  })
  it('icons: same-origin http(s) and raster data: kept quietly; svg and script removed', () => {
    const r = ok('groups:\n- name: G\n  links:\n  - {url: "http://a.com:8080/x", icon: "http://a.com:8080/f.ico"}\n  - {url: "https://b.com", icon: "data:image/svg+xml;base64,PHN2Zz4="}\n  - {url: "https://c.com", icon: "javascript:x"}\n  - {url: "https://e.com", icon: "data:image/png;base64,AA"}\n')
    expect(r.collection.groups[0].links.map((l) => l.icon)).toEqual(['http://a.com:8080/f.ico', undefined, undefined, 'data:image/png;base64,AA'])
    expect(msgs(r).filter((m) => m.includes('ignored'))).toEqual([])
  })
  it('a cross-origin link icon is kept in the file with an info issue (D1), and survives a save', () => {
    for (const icon of ['https://cdn.x.test/d.ico', 'http://a.com/i.png', 'https://x.com/i.png']) {
      const r = ok(L(`icon: "${icon}"`))
      expect(r.collection.groups[0].links[0].icon).toBe(icon)
      expect(r.issues).toContainEqual({ path: 'groups[0].links[0]', message: '1 icon ignored: different site than the link (groups[0].links[0])' })
      expect(ok(serializeCollection(r.collection)).collection.groups[0].links[0].icon).toBe(icon)
    }
  })
  it('remote group and type icons are kept with an info issue; the renderer never loads them', () => {
    const g = ok('groups:\n- {name: G, icon: "https://a.com/i.png"}\nsettings:\n  types:\n  - {id: a, name: A, icon: "https://a.com/t.png"}\n')
    expect(g.collection.groups[0].icon).toBe('https://a.com/i.png')
    expect(g.collection.settings.types[0].icon).toBe('https://a.com/t.png')
    expect(g.issues.filter((i) => i.message.includes('ignored'))).toEqual([
      { path: 'settings.types[0]', message: '2 icons ignored: groups and types cannot load image URLs (settings.types[0], groups[0])' },
    ])
    expect(msgs(g)).not.toContain('Unsafe icon removed')
    expect(ok('groups:\n- {name: G, icon: "data:image/png;base64,AA"}\n').collection.groups[0].icon).toBe('data:image/png;base64,AA')
  })
  it('ignored-icon notices collapse into one issue per reason; unsafe removals stay one per item', () => {
    const links = Array.from({ length: 6 }, (_, i) => `  - {url: "https://a${i}.com", icon: "https://cdn.x.test/${i}.ico"}`)
    const r = ok(`groups:\n- name: G\n  links:\n${links.join('\n')}\n  - {url: "https://b.com", icon: "javascript:x"}\n  - {url: "https://c.com", icon: "javascript:y"}\n`)
    expect(r.collection.groups[0].links.slice(0, 6).every((l) => l.icon?.startsWith('https://cdn.'))).toBe(true)
    const ignored = r.issues.filter((i) => i.message.includes('ignored'))
    expect(ignored).toEqual([{
      path: 'groups[0].links[0]',
      message: '6 icons ignored: different site than the link (groups[0].links[0], groups[0].links[1], groups[0].links[2], groups[0].links[3] +2 more)',
    }])
    expect(msgs(r).filter((m) => m === 'Unsafe icon removed')).toHaveLength(2)
  })
})

describe('serializeCollection', () => {
  it('writes only settings that differ from the defaults, and the format version', () => {
    const c = emptyCollection()
    expect(serializeCollection(c)).toBe(`version: ${FORMAT_VERSION}\nsettings: {}\ngroups: []\ntrash: []\n`)
    c.settings.iconService = 'duckduckgo'
    c.settings.tags = { a: { color: 'red' } }
    const out = serializeCollection(c)
    expect(out).toContain('iconService: duckduckgo')
    expect(out).toContain('tags:')
    expect(out).not.toMatch(/openTabsConfirmAbove|autosave|smart/)
    expect(ok(out).collection.settings).toEqual(c.settings)
  })
  it('keeps unknown keys at all levels', () => {
    const text = 'x: 1\nsettings:\n  s: 2\ngroups:\n- name: G\n  custom: 7\n  links:\n  - {id: a, url: "https://a.com", title: a, extra: 9}\n'
    const out = serializeCollection(ok(text).collection)
    for (const s of ['custom: 7', 'extra: 9', 'x: 1', 's: 2']) expect(out).toContain(s)
  })

  it('orders top-level keys', () => {
    const out = serializeCollection(ok('trash: []\ngroups: []\n').collection)
    expect(out.indexOf('version')).toBeLessThan(out.indexOf('settings'))
    expect(out.indexOf('settings')).toBeLessThan(out.indexOf('groups'))
    expect(out.indexOf('groups')).toBeLessThan(out.indexOf('trash'))
  })

  it('round-trips', () => {
    const c: Collection = {
      version: FORMAT_VERSION,
      settings: structuredClone(DEFAULT_SETTINGS),
      groups: [
        { id: 'g_00000001', name: 'A', added: T, updated: T, groups: [], links: [link('l_00000001', 'https://a.com', { tags: ['x'], short: 'a' })] },
        { id: 'g_00000002', name: 'B', added: T, updated: T, links: [], groups: [{ id: 'g_00000003', name: 'C', added: T, updated: T, links: [link('l_00000002', 'https://c.com')], groups: [] }] },
      ],
      trash: [],
    }
    expect(ok(serializeCollection(c)).collection).toEqual(c)
  })
  it('round-trips settings.view and group.view, unknown values included', () => {
    const c: Collection = {
      version: FORMAT_VERSION,
      settings: { ...structuredClone(DEFAULT_SETTINGS), view: 'table' },
      groups: [
        { id: 'g_00000001', name: 'A', view: 'miller', added: T, updated: T, groups: [], links: [] },
        { id: 'g_00000002', name: 'B', view: 'bogus' as never, added: T, updated: T, groups: [], links: [] },
      ],
      trash: [],
    }
    const out = serializeCollection(c)
    expect(out).toContain('view: table')
    expect(ok(out).collection).toEqual(c)
  })
})

describe('settings.table', () => {
  it('keeps valid widths, sort and filters, and round-trips them', () => {
    const r = ok('settings:\n  table:\n    widths: { domain: 200, short: 80 }\n    sort: { key: title, dir: desc }\n    filters: { tags: dev, title: rust, added: "30" }\n')
    expect(r.issues).toEqual([])
    const t = r.collection.settings.table
    expect(t).toEqual({ widths: { domain: 200, short: 80 }, sort: { key: 'title', dir: 'desc' }, filters: { tags: 'dev', title: 'rust', added: '30' } })
    expect(ok(serializeCollection(r.collection)).collection.settings.table).toEqual(t)
  })
  it('drops unknown columns, clamps widths and reports each fix', () => {
    const r = ok('settings:\n  table:\n    widths: { domain: 5000, title: 300, nope: 90, type: x }\n    sort: { key: nope, dir: up }\n    filters: { nope: a, added: "9", url: b, short: go }\n')
    expect(r.collection.settings.table).toEqual({ widths: { domain: 640 }, filters: { short: 'go' } })
    const paths = r.issues.map((i) => i.path)
    expect(paths).toEqual(
      expect.arrayContaining(['settings.table.widths.domain', 'settings.table.widths.title', 'settings.table.widths.nope', 'settings.table.widths.type', 'settings.table.sort', 'settings.table.filters.nope', 'settings.table.filters.added', 'settings.table.filters.url']),
    )
  })
  it('removes an invalid or empty table and writes nothing for it', () => {
    const bad = ok('settings:\n  table: 3\n')
    expect(bad.collection.settings.table).toBeUndefined()
    expect(bad.issues).toEqual([{ path: 'settings.table', message: 'Invalid table settings removed' }])
    const empty = ok('settings:\n  table: { widths: {}, filters: { title: "" } }\n')
    expect(empty.collection.settings.table).toBeUndefined()
    expect(serializeCollection(empty.collection)).not.toContain('table')
  })
})

describe('groups[].sort', () => {
  it('keeps the five keys', () => {
    for (const k of ['manual', 'title', 'added', 'updated', 'domain']) {
      const r = ok(`groups:\n  - { id: g1, name: G, sort: ${k} }\n`)
      expect(r.collection.groups[0].sort).toBe(k)
      expect(r.issues).toEqual([])
    }
  })
  it('drops an unknown sort with an issue, nested too', () => {
    const r = ok('groups:\n  - id: g1\n    name: G\n    sort: bogus\n    groups:\n      - { id: g2, name: H, sort: 3 }\n')
    expect(r.collection.groups[0].sort).toBeUndefined()
    expect(r.collection.groups[0].groups[0].sort).toBeUndefined()
    expect(r.issues.map((i) => i.path)).toEqual(['groups[0].sort', 'groups[0].groups[0].sort'])
  })
})
