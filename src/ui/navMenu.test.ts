import { expect, test, vi } from 'vitest'
import type { Group } from '../model/types'
import { groupMenu, smartMenu, tagMenu, trashMenu, type GroupActions } from './navMenu'

const link = (id: string, url: string) => ({ id, title: id, url, added: '', updated: '' })
const g: Group = {
  id: 'g1', name: 'Dev', added: '', updated: '',
  links: [link('a', 'https://a.test/'), link('b', 'javascript:alert(1)')],
  groups: [{ id: 'g2', name: 'Sub', added: '', updated: '', links: [link('c', 'https://c.test/')], groups: [] }],
}
const key = (a: string) => ({ edit: 'E', trash: 'Del' })[a]
const labels = (items: { label: string }[]) => items.map((i) => i.label)
const acts = (): GroupActions => ({ openUrls: vi.fn(), addLink: vi.fn(), newSubgroup: vi.fn(), edit: vi.fn(), move: vi.fn(), trash: vi.fn() })

test('group: open all (safe urls, whole branch), toggle, edits, then trash after a separator', () => {
  const a = acts()
  const items = groupMenu(g, { open: true, setOpen: vi.fn(), key }, a)
  expect(labels(items)).toEqual(['Open all in tabs', 'Collapse', 'Add link here', 'New subgroup…', 'Edit group…', 'Move group…', 'Move group to Trash'])
  items[0].onSelect()
  expect(a.openUrls).toHaveBeenCalledWith(['https://a.test/', 'https://c.test/'])
  expect(items[0].title).toBe('Open 2 links in new tabs')
  expect(items.find((i) => i.label === 'Edit group…')!.shortcut).toBe('E')
  expect(items.find((i) => i.label === 'Move group…')!.shortcut).toBe('M')
  expect(items.at(-1)).toMatchObject({ sep: true, shortcut: 'Del' })
  for (const [i, fn] of [[2, a.addLink], [3, a.newSubgroup], [4, a.edit], [5, a.move], [6, a.trash]] as const) {
    items[i].onSelect()
    expect(fn).toHaveBeenCalledWith('g1')
  }
})

test('group: collapsed shows Expand; a leaf has no toggle; read-only keeps only open all', () => {
  const setOpen = vi.fn()
  const shut = groupMenu(g, { open: false, setOpen, key }, acts())
  expect(shut[1]).toMatchObject({ label: 'Expand', shortcut: '→' })
  shut[1].onSelect()
  expect(setOpen).toHaveBeenCalledWith(true)
  expect(labels(groupMenu(g, { key }, acts()))).not.toContain('Expand')
  expect(labels(groupMenu(g, { open: true, setOpen, key }, { openUrls: vi.fn() }))).toEqual(['Open all in tabs', 'Collapse'])
})

test('open all is disabled with a reason when nothing can open', () => {
  const empty = { ...g, links: [], groups: [] }
  expect(groupMenu(empty, { key }, acts())[0]).toMatchObject({ disabled: true, title: 'No links to open' })
})

test('tag: show (disabled while shown) and open all', () => {
  const show = vi.fn()
  const open = vi.fn()
  const items = tagMenu({ tag: 'work', active: false, urls: ['https://a.test/'], show, openUrls: open })
  expect(labels(items)).toEqual(['Show links with tag', 'Open all in tabs'])
  items[0].onSelect()
  items[1].onSelect()
  expect(show).toHaveBeenCalled()
  expect(open).toHaveBeenCalledWith(['https://a.test/'])
  expect(items[1].title).toBe('Open 1 link in new tabs')
  expect(tagMenu({ tag: 'work', active: true, urls: [], show, openUrls: open })[0]).toMatchObject({ disabled: true, title: 'Already showing links tagged work' })
})

test('smart: open, open all, rename, delete; read-only drops the edits', () => {
  const run = vi.fn()
  const rename = vi.fn()
  const remove = vi.fn()
  const items = smartMenu({ urls: ['https://a.test/'], run, openUrls: vi.fn(), rename, remove })
  expect(labels(items)).toEqual(['Open', 'Open all in tabs', 'Rename…', 'Delete'])
  expect(items[2].sep).toBe(true)
  items[0].onSelect()
  items[2].onSelect()
  items[3].onSelect()
  expect([run, rename, remove].every((f) => f.mock.calls.length === 1)).toBe(true)
  expect(labels(smartMenu({ urls: [], run, openUrls: vi.fn() }))).toEqual(['Open', 'Open all in tabs'])
})

test('trash: empty, disabled with a reason when already empty; none when read-only', () => {
  const empty = vi.fn()
  const [item] = trashMenu({ count: 3, empty })
  expect(item.label).toBe('Empty Trash…')
  item.onSelect()
  expect(empty).toHaveBeenCalled()
  expect(trashMenu({ count: 0, empty })[0]).toMatchObject({ disabled: true, title: 'Trash is already empty' })
  expect(trashMenu({ count: 3 })).toEqual([])
})
