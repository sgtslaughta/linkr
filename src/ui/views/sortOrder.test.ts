import { describe, expect, test, vi } from 'vitest'
import { emptyCollection, type Collection, type Group, type Link } from '../../model/types'
import { groupMenu } from '../navMenu'
import { columnLinks, columnsOf } from './startCols'
import type { SectionState } from './startSections'

const T = '2026-01-01T00:00:00.000Z'
const l = (id: string, title: string): Link => ({ id, title, url: `https://${id}.example`, added: T, updated: T })
const g = (id: string, links: Link[], extra: Partial<Group> = {}): Group => ({ id, name: id, added: T, updated: T, links, groups: [], ...extra })

function lib(): Collection {
  const c = emptyCollection()
  c.groups = [g('top', [l('t2', 'B'), l('t1', 'A')], { sort: 'title', groups: [g('sub', [l('s2', 'Y'), l('s1', 'X')], { sort: 'title' })] })]
  return c
}
const open: SectionState = { open: new Map(), dragOpen: new Set() } // small sections start open
const ids = (x: Link[]) => x.map((i) => i.id)

describe('sorted order beyond the list', () => {
  test('Start: a sorted subgroup section walks sorted (j/k, ranges, Ctrl+A)', () => {
    const cols = columnsOf(lib(), 'top')
    const sub = cols.find((c) => c.key === 'sub')!
    expect(ids(sub.links)).toEqual(['s1', 's2'])
    const inCol = cols[0]
    expect(ids(columnLinks(inCol, new Set(), null, open))).toEqual(['t1', 't2'])
    const topCols = columnsOf(lib(), null)
    const col = topCols.find((c) => c.key === 'top')!
    const walked = columnLinks(col, new Set(), null, open)
    expect(ids(walked)).toEqual(['t1', 't2', 's1', 's2'])
  })

  test('Start column Open all follows the sorted order', () => {
    expect(ids(columnsOf(lib(), null).find((c) => c.key === 'top')!.all)).toEqual(['t1', 't2', 's1', 's2'])
  })

  test('nav menu Open all in tabs follows the sorted order', () => {
    const open = vi.fn()
    const items = groupMenu(lib().groups[0], { key: () => '' }, { openUrls: open })
    items[0].onSelect()
    expect(open).toHaveBeenCalledWith(['t1', 't2', 's1', 's2'].map((i) => `https://${i}.example`))
  })
})
