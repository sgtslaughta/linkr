import { describe, expect, it } from 'vitest'
import { emptyCollection, type Link } from '../model/types'
import { resolveGo } from './go'

const L = (id: string, url: string, short: string, extra: Partial<Link> = {}): Link => ({
  id, url, title: id, short, added: '', updated: '', ...extra,
})
const g = (id: string, links: Link[]) => ({ id, name: id, added: '', updated: '', links, groups: [] })

const c = emptyCollection()
c.groups = [
  g('g1', [L('a', 'https://github.com', 'gh'), L('b', 'https://doc.rust-lang.org', 'rs', { archived: true }), L('u', 'javascript:x', 'bad')]),
]
c.trash = [{ item: L('t', 'https://old.example', 'old'), from: 'g1', deleted: '' }]

describe('resolveGo', () => {
  it('redirects on exact short', () => {
    expect(resolveGo(c, 'gh')).toEqual({ kind: 'redirect', url: 'https://github.com', id: 'a' })
    expect(resolveGo(c, ' GH ')).toEqual({ kind: 'redirect', url: 'https://github.com', id: 'a' })
  })
  it('falls through for archived, trash, extra args, empty, unsafe', () => {
    expect(resolveGo(c, 'rs')).toEqual({ kind: 'palette', q: 'rs' })
    expect(resolveGo(c, 'old')).toEqual({ kind: 'palette', q: 'old' })
    expect(resolveGo(c, 'gh issues')).toEqual({ kind: 'palette', q: 'gh issues' })
    expect(resolveGo(c, '')).toEqual({ kind: 'palette', q: '' })
    expect(resolveGo(c, 'bad')).toEqual({ kind: 'palette', q: 'bad' })
  })
})
