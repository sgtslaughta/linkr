import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test, vi } from 'vitest'
import { emptyCollection, type Link } from '../../model/types'
import { addGroup, findGroup } from '../../model/tree'
import { useLibrary } from '../../store/library'
import { DndShell, isDragging, onDragEnd } from '../Dnd'
import { Shell } from '../Shell'
import { LinkTiles } from './LinkTiles'
import { rowRange, segments, slotsOf, WINDOW_ABOVE } from './tileWindow'

const T = '2026-01-01T00:00:00.000Z'
const mk = (n: number): Link[] => Array.from({ length: n }, (_, i) => ({ id: `l_${i}`, url: `https://s${i % 9}.example/${i}`, title: `Link ${i}`, added: T, updated: T }))
const options = () => document.querySelectorAll('li.tile')
const ids = () => [...options()].map((o) => o.id.slice(4))

describe('window math', () => {
  test('rowRange: viewport rows plus overscan, clamped', () => {
    expect(rowRange(1000, { stride: 100, off: 16 }, 0, 500)).toEqual([0, 7])
    expect(rowRange(1000, { stride: 100, off: 16 }, 5016, 500)).toEqual([48, 57])
    expect(rowRange(10, { stride: 100, off: 16 }, 5000, 500)).toEqual([10, 10])
  })
  test('segments merge the window with the kept rows', () => {
    expect(segments([10, 14], [3, 12, 13, 40], 100)).toEqual([[3, 4], [10, 14], [40, 41]])
    expect(segments([0, 0], [-1, 200], 100)).toEqual([])
  })
  test('slotsOf: links by index, spacers span the rows left out', () => {
    expect(slotsOf([[1, 2], [4, 5]], 2, 9, 5)).toEqual([{ spacer: 1 }, { i: 2 }, { i: 3 }, { spacer: 2 }, { i: 8 }])
  })
})

function tiles(links: Link[], selectedId: string | null = null, canDrag = true) {
  return (
    <DndShell>
      <div className="cards">
      <LinkTiles links={links} settings={useLibrary.getState().collection.settings} selectedId={selectedId} onSelect={() => {}} style="tile" fields={['icon', 'domain', 'tags']} canDrag={canDrag} />
      </div>
    </DndShell>
  )
}

describe('LinkTiles windowing', () => {
  test('up to the threshold every card renders, with no windowing marks', () => {
    render(tiles(mk(WINDOW_ABOVE)))
    expect(options()).toHaveLength(WINDOW_ABOVE)
    expect(screen.getByRole('listbox')).not.toHaveAttribute('data-count')
    expect(options()[0]).not.toHaveAttribute('aria-setsize')
  })

  test('10000 links render fewer than 100 cards; each knows its place among all', () => {
    render(tiles(mk(10000)))
    expect(options().length).toBeGreaterThan(0)
    expect(options().length).toBeLessThan(100)
    expect(screen.getByRole('listbox')).toHaveAttribute('data-count', '10000')
    expect(options()[0]).toHaveAttribute('aria-setsize', '10000')
    expect(options()[0]).toHaveAttribute('aria-posinset', '1')
    expect(options()[3]).toHaveAttribute('aria-posinset', '4')
  })

  test('the selected card stays mounted far outside the window, in place order', () => {
    render(tiles(mk(10000), 'l_9000'))
    const sel = document.getElementById('row-l_9000')!
    expect(sel).toHaveAttribute('aria-selected', 'true')
    expect(sel).toHaveAttribute('aria-posinset', '9001')
    expect(screen.getByRole('listbox')).toHaveAttribute('aria-activedescendant', 'row-l_9000')
    expect(options().length).toBeLessThan(100)
    expect(document.querySelectorAll('.tiles-gap')).toHaveLength(2) // window, gap, selected, gap
  })

  test('a spacer is hidden from assistive tech and does not break the option count', () => {
    render(tiles(mk(1000), 'l_500'))
    for (const g of document.querySelectorAll('.tiles-gap')) {
      expect(g).toHaveAttribute('aria-hidden', 'true')
      expect(g).toHaveAttribute('role', 'none')
    }
    expect(screen.getAllByRole('option').length).toBe(options().length)
  })

  test('the focused card stays mounted when the window moves away', () => {
    render(tiles(mk(1000)))
    const first = options()[0] as HTMLElement
    const grip = first.querySelector<HTMLElement>('.grip')!
    act(() => grip.focus())
    expect(ids()).toContain('l_0')
  })

  test('the dragged card stays mounted and drags still reorder visible cards', async () => {
    const c = emptyCollection()
    const gid = addGroup(c, null, 'Big')
    c.groups[0].links = mk(1000)
    act(() => {
      useLibrary.getState().load(c)
      useLibrary.getState().select({ groupId: gid, linkId: null })
    })
    const user = userEvent.setup()
    render(tiles(findGroup(useLibrary.getState().collection, gid)!.links))
    screen.getAllByRole('button', { name: /^Drag Link 0$/ })[0].focus()
    await user.keyboard(' ')
    expect(isDragging()).toBe(true)
    expect(ids()).toContain('l_0')
    await user.keyboard('{Escape}')
    expect(isDragging()).toBe(false)
    act(() => onDragEnd({ active: { id: 'l_0' }, over: { id: 'l_2' } }))
    expect(findGroup(useLibrary.getState().collection, gid)!.links.slice(0, 3).map((l) => l.id)).toEqual(['l_1', 'l_2', 'l_0'])
  })
})

describe('keyboard in a 10k Cards list', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = vi.fn()
    localStorage.clear()
    const c = emptyCollection()
    const gid = addGroup(c, null, 'Big')
    c.groups[0].links = mk(10000)
    act(() => {
      useLibrary.getState().load(c)
      useLibrary.getState().select({ groupId: gid, linkId: null })
    })
  })

  test('j walks to the 500th link; it is mounted, selected and scrolled to', () => {
    render(<Shell />)
    const list = screen.getByRole('listbox')
    list.focus()
    for (let k = 0; k < 500; k++) fireEvent.keyDown(list, { key: 'j' })
    expect(useLibrary.getState().selection.linkId).toBe('l_499')
    const el = document.getElementById('row-l_499')!
    expect(el).toHaveAttribute('aria-selected', 'true')
    expect(el).toHaveAttribute('aria-posinset', '500')
    expect(options().length).toBeLessThan(100)
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts.at(-1)).toBe(el)
  }, 60_000) // 500 renders of a 10k list

  test('End and Home reach the last and first links, mounted', () => {
    render(<Shell />)
    const list = screen.getByRole('listbox')
    list.focus()
    fireEvent.keyDown(list, { key: 'End' })
    expect(useLibrary.getState().selection.linkId).toBe('l_9999')
    expect(document.getElementById('row-l_9999')).toHaveAttribute('aria-posinset', '10000')
    fireEvent.keyDown(list, { key: 'Home' })
    expect(useLibrary.getState().selection.linkId).toBe('l_0')
    expect(document.getElementById('row-l_0')).toBeInTheDocument()
    expect(options().length).toBeLessThan(100)
  })

  test('a sorted group windows in its sorted order', () => {
    act(() => useLibrary.getState().edit((d) => void (d.groups[0].sort = 'title')))
    render(<Shell />)
    expect(document.getElementById('row-l_0')).toHaveAttribute('aria-posinset', '1')
    expect(screen.getByLabelText('Sort')).toHaveValue('title')
  })
})
