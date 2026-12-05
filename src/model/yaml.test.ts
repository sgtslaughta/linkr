import { describe, expect, it } from 'vitest'
import { parseCollection, serializeCollection } from './yaml'
import { DEFAULT_SETTINGS, type Collection } from './types'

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
    expect(ok('version: 2\n').readOnly).toBe(true)
  })

  it('fills missing timestamps and ids', () => {
    const g = ok('groups:\n- name: G\n').collection.groups[0]
    expect(g.id).toMatch(/^g_/)
    expect(Date.parse(g.added)).not.toBeNaN()
  })
})

describe('serializeCollection', () => {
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
      version: 1,
      settings: structuredClone(DEFAULT_SETTINGS),
      groups: [
        { id: 'g_00000001', name: 'A', added: T, updated: T, groups: [], links: [link('l_00000001', 'https://a.com', { tags: ['x'], short: 'a' })] },
        { id: 'g_00000002', name: 'B', added: T, updated: T, links: [], groups: [{ id: 'g_00000003', name: 'C', added: T, updated: T, links: [link('l_00000002', 'https://c.com')], groups: [] }] },
      ],
      trash: [],
    }
    expect(ok(serializeCollection(c)).collection).toEqual(c)
  })
})
