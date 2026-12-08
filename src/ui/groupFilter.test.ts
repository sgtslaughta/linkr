import type { Group } from '../model/types'
import { filterGroups, groupIndex, shownTree } from './groupFilter'

const g = (id: string, name: string, groups: Group[] = []): Group => ({ id, name, added: '', updated: '', links: [], groups })

const tree = [
  g('a', 'Work', [g('a1', 'Café notes', [g('a11', 'Résumés')]), g('a2', 'Projects')]),
  g('b', 'Home', [g('b1', 'Stores')]),
]

test('the index lists every group in tree order with depth and ancestors', () => {
  expect(groupIndex(tree).map((r) => [r.id, r.depth, r.anc])).toEqual([
    ['a', 0, []],
    ['a1', 1, ['a']],
    ['a11', 2, ['a', 'a1']],
    ['a2', 1, ['a']],
    ['b', 0, []],
    ['b1', 1, ['b']],
  ])
})

test('an empty query is the identity: every row, all matching, nothing highlighted', () => {
  const idx = groupIndex(tree)
  const r = filterGroups(idx, '  ')
  expect(r.rows.map((x) => x.id)).toEqual(idx.map((x) => x.id))
  expect(r.rows.every((x) => x.match && !x.hit)).toBe(true)
  expect(r.matches).toBe(idx.length)
})

test('keeps matches plus their ancestors, ancestors marked as context', () => {
  const r = filterGroups(groupIndex(tree), 'res')
  expect(r.rows.map((x) => [x.id, x.match])).toEqual([
    ['a', false],
    ['a1', false],
    ['a11', true],
    ['b', false],
    ['b1', true],
  ])
  expect(r.matches).toBe(2)
})

test('case- and diacritic-insensitive substring, highlight spans the original text', () => {
  const idx = groupIndex(tree)
  const cafe = filterGroups(idx, 'CAFE').rows.find((x) => x.id === 'a1')!
  expect(cafe.hit).toEqual([0, 4])
  expect(cafe.name.slice(...cafe.hit!)).toBe('Café')
  const resume = filterGroups(idx, 'sumé').rows.find((x) => x.id === 'a11')!
  expect(resume.name.slice(...resume.hit!)).toBe('sumé')
  expect(filterGroups(idx, 'zzz')).toEqual({ rows: [], matches: 0 })
})

test('1000 groups: correct and well under a frame per keystroke', () => {
  // 10 roots x 9 children x 10 grandchildren = 1000 groups
  const big = Array.from({ length: 10 }, (_, i) =>
    g(`r${i}`, `Area ${i}`, Array.from({ length: 9 }, (_, j) =>
      g(`r${i}-${j}`, `Team ${i}.${j}`, Array.from({ length: 10 }, (_, k) => g(`r${i}-${j}-${k}`, `Projekt ${i}.${j}.${k} Ünïcode`))))),
  )
  const idx = groupIndex(big)
  expect(idx).toHaveLength(1000)
  const r = filterGroups(idx, 'projekt 3.4.')
  expect(r.matches).toBe(10)
  expect(r.rows.map((x) => x.id).slice(0, 3)).toEqual(['r3', 'r3-4', 'r3-4-0'])
  expect(filterGroups(idx, 'unicode').matches).toBe(900)
  const t0 = performance.now()
  for (const q of ['p', 'pr', 'pro', 'proj', 'proje', 'projek', 'projekt', 'projekt 9', 'unic', 'team 5']) filterGroups(idx, q)
  // ten keystrokes; budget is 16ms each, asserted loosely for slow CI
  expect((performance.now() - t0) / 10).toBeLessThan(16)
})

test('rows carry subgroup count, live links in the subtree and the full path', () => {
  const t = structuredClone(tree)
  const link = (id: string, archived = false) => ({ id, url: `https://${id}.example.com/`, title: id, tags: [], added: '', updated: '', ...(archived ? { archived } : {}) })
  t[0].links = [link('x')]
  t[0].groups[0].groups[0].links = [link('y'), link('z', true)]
  const a = groupIndex(t)
  expect(a.map((r) => [r.id, r.kids, r.deep])).toEqual([['a', 2, 2], ['a1', 1, 1], ['a11', 0, 1], ['a2', 0, 0], ['b', 1, 0], ['b1', 0, 0]])
  expect(a[2].path).toBe('Work › Café notes › Résumés')
})

test('shownTree hides rows under collapsed groups and sets ARIA tree positions', () => {
  const idx = groupIndex(tree)
  const all = filterGroups(idx, '').rows
  expect(shownTree(all, new Set(['a1'])).map((r) => [r.id, r.depth + 1, r.posinset, r.setsize, r.open])).toEqual([
    ['a', 1, 1, 2, true],
    ['a1', 2, 1, 2, false],
    ['a2', 2, 2, 2, undefined],
    ['b', 1, 2, 2, true],
    ['b1', 2, 1, 1, undefined],
  ])
  expect(shownTree(all, new Set(['a'])).map((r) => r.id)).toEqual(['a', 'b', 'b1'])
  // filtering: nothing collapsed; sizes count the rows on screen
  expect(shownTree(filterGroups(idx, 'sumé').rows).map((r) => [r.id, r.setsize, r.open])).toEqual([['a', 1, true], ['a1', 1, true], ['a11', 1, undefined]])
})
