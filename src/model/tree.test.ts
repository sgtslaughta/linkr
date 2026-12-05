import { describe, expect, it } from 'vitest'
import { emptyCollection } from './types'
import type { Collection } from './types'
import {
  addGroup, addLink, collectLinks, findGroup, findLink, moveGroup, moveLink,
  parentOf, removeItem, updateGroup, updateLink,
} from './tree'

function fixture() {
  const c: Collection = emptyCollection()
  const dev = addGroup(c, null, 'Dev')
  const rust = addGroup(c, dev, 'Rust')
  const other = addGroup(c, null, 'Other')
  const l = (g: string, t: string, archived = false) =>
    addLink(c, g, { url: `https://x.com/${t}`, title: t, archived })
  const a = l(dev, 'a')
  const b = l(rust, 'b')
  l(rust, 'c', true)
  const d = l(dev, 'd')
  return { c, dev, rust, other, a, b, d }
}

describe('tree', () => {
  it('add then find round trip', () => {
    const { c, dev, a } = fixture()
    expect(findGroup(c, dev)?.name).toBe('Dev')
    const f = findLink(c, a)
    expect(f?.link.title).toBe('a')
    expect(f?.group.id).toBe(dev)
    expect(findLink(c, 'nope')).toBeUndefined()
  })

  it('parentOf', () => {
    const { c, dev, rust } = fixture()
    expect(parentOf(c, dev)).toBeNull()
    expect(parentOf(c, rust)?.id).toBe(dev)
  })

  it('updateLink bumps updated', () => {
    const { c, a } = fixture()
    findLink(c, a)!.link.updated = '2000-01-01T00:00:00.000Z'
    updateLink(c, a, { title: 'z' })
    const l = findLink(c, a)!.link
    expect(l.title).toBe('z')
    expect(l.updated).not.toBe('2000-01-01T00:00:00.000Z')
  })

  it('updateGroup patches', () => {
    const { c, dev } = fixture()
    updateGroup(c, dev, { name: 'D2' })
    expect(findGroup(c, dev)?.name).toBe('D2')
  })

  it('moveLink to index 0 of another group', () => {
    const { c, a, other } = fixture()
    addLink(c, other, { url: 'https://y.com', title: 'y' })
    moveLink(c, a, other, 0)
    expect(findGroup(c, other)!.links[0].id).toBe(a)
    expect(findLink(c, a)!.group.id).toBe(other)
  })

  it('moveGroup into own child throws', () => {
    const { c, dev, rust } = fixture()
    expect(() => moveGroup(c, dev, rust, 0)).toThrow('Cannot move a group into itself')
    expect(() => moveGroup(c, dev, dev, 0)).toThrow('Cannot move a group into itself')
  })

  it('moveGroup to top level and removeItem', () => {
    const { c, rust, b } = fixture()
    moveGroup(c, rust, null, 0)
    expect(c.groups[0].id).toBe(rust)
    removeItem(c, b)
    expect(findLink(c, b)).toBeUndefined()
    removeItem(c, rust)
    expect(findGroup(c, rust)).toBeUndefined()
  })

  it('collectLinks recursive skips archived, own first', () => {
    const { c, dev } = fixture()
    const g = findGroup(c, dev)!
    expect(collectLinks(g, true).map((x) => x.title)).toEqual(['a', 'd', 'b'])
    expect(collectLinks(g, false).map((x) => x.title)).toEqual(['a', 'd'])
  })
})
