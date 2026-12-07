import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import { DEFAULT_SETTINGS, type Collection, type Link } from '../../model/types'
import { findGroup } from '../../model/tree'
import { useViewPrefs } from '../../views/viewPrefs'
import { useLibrary } from '../../store/library'
import { shown, useSelection } from '../selection/store'
import { onDragEnd } from '../Dnd'
import { Shell } from '../Shell'
import { tipText } from '../tooltip/testkit'

const T = '2026-01-01T00:00:00.000Z'
const mk = (id: string, title: string, url: string, added = T): Link => ({ id, title, url, added, updated: T })
const links = [mk('l1', 'Charlie', 'https://z.com', '2026-01-03T00:00:00.000Z'), mk('l2', 'alpha', 'https://m.com', '2026-01-01T00:00:00.000Z'), mk('l3', 'Bravo', 'https://a.com', '2026-01-02T00:00:00.000Z')]
const col = (sort?: string, readOnly = false): [Collection, boolean] => [
  { version: 2, settings: structuredClone(DEFAULT_SETTINGS), trash: [], groups: [{ id: 'g1', name: 'G', added: T, updated: T, links: structuredClone(links), groups: [], ...(sort && { sort }) }] } as unknown as Collection,
  readOnly,
]
const load = (sort?: string, ro = false, view?: string) => {
  const [c] = col(sort)
  if (view) c.settings.view = view as 'start'
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.setState({ readOnly: ro })
    useLibrary.getState().select({ groupId: 'g1', linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}
const selected = () => document.querySelector('[aria-selected=true]')?.id.slice(4)
const titles = () => [...document.querySelectorAll('.tile[role="row"] .tile-t')].map((e) => e.textContent)

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
  useSelection.setState({ ids: new Set(), anchor: null })
  useLibrary.setState({ readOnly: false })
})

describe('per-group sort', () => {
  test('manual shows file order, and no hint', () => {
    load()
    expect(titles()).toEqual(['Charlie', 'alpha', 'Bravo'])
    expect(screen.getByLabelText('Sort')).toHaveValue('manual')
    expect(screen.queryByText(/switch to Manual/)).toBeNull()
  })

  test.each([
    ['title', ['alpha', 'Bravo', 'Charlie']],
    ['added', ['Charlie', 'Bravo', 'alpha']],
    ['domain', ['Bravo', 'alpha', 'Charlie']],
  ])('%s sorts the list', (k, want) => {
    load(k)
    expect(titles()).toEqual(want)
  })

  test('choosing a sort reorders, saves in the group and is one undo step; the file order is untouched', async () => {
    const user = load()
    await user.selectOptions(screen.getByLabelText('Sort'), 'title')
    expect(titles()).toEqual(['alpha', 'Bravo', 'Charlie'])
    expect(findGroup(useLibrary.getState().collection, 'g1')!.sort).toBe('title')
    expect(findGroup(useLibrary.getState().collection, 'g1')!.links.map((l) => l.id)).toEqual(['l1', 'l2', 'l3'])
    act(() => useLibrary.getState().undo())
    expect(findGroup(useLibrary.getState().collection, 'g1')!.sort).toBeUndefined()
    expect(titles()).toEqual(['Charlie', 'alpha', 'Bravo'])
  })

  test('non-manual: hint explains no drag and no grips are offered', () => {
    load('title')
    expect(screen.getByText('Sorted by Title: switch to Manual to drag')).toBeInTheDocument()
    expect(document.querySelector('.grip')).toBeNull()
  })

  test('manual offers grips', () => {
    load()
    expect(document.querySelector('.grip')).not.toBeNull()
  })

  test('j/k and Home/End walk the sorted order', async () => {
    const user = load('title')
    await user.click(screen.getByRole('grid'))
    await user.keyboard('j')
    expect(document.querySelector('[aria-selected=true]')?.id).toBe('row-l2')
    await user.keyboard('j')
    expect(document.querySelector('[aria-selected=true]')?.id).toBe('row-l3')
    await user.keyboard('j')
    expect(document.querySelector('[aria-selected=true]')?.id).toBe('row-l1')
  })

  test('read-only: the control is disabled and says why', () => {
    load('title', true)
    const s = screen.getByLabelText('Sort')
    expect(s).toBeOff()
    expect(tipText(s)).toMatch(/can.t be changed|read-only/i)
    expect(s).toHaveAccessibleDescription(/can.t be changed|read-only/i)
    expect(titles()).toEqual(['alpha', 'Bravo', 'Charlie'])
  })

  test('not offered in search results', async () => {
    const user = load('title')
    await user.type(screen.getByRole('searchbox'), 'a')
    expect(screen.queryByLabelText('Sort')).toBeNull()
  })

  test('Columns (Start), Start (Miller) and Table follow the group sort', () => {
    load('title', false, 'start')
    expect([...document.querySelectorAll('.start-t')].map((e) => e.textContent)).toEqual(['alpha', 'Bravo', 'Charlie'])
    cleanup()
    load('added', false, 'miller')
    expect([...document.querySelectorAll('.miller-link')].map((e) => e.textContent)).toEqual(['Charlie', 'Bravo', 'alpha'])
    cleanup()
    load('domain', false, 'table')
    expect(screen.getByRole('grid').textContent!.indexOf('Bravo')).toBeLessThan(screen.getByRole('grid').textContent!.indexOf('alpha'))
  })

  test('Home/End, Shift range and Ctrl+A follow the sorted order', async () => {
    const user = load('title')
    await user.click(screen.getByRole('grid'))
    await user.keyboard('{End}')
    expect(selected()).toBe('l1')
    await user.keyboard('{Home}')
    expect(selected()).toBe('l2')
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}')
    expect([...useSelection.getState().ids]).toEqual(['l2', 'l3', 'l1'])
    useSelection.setState({ ids: new Set(), anchor: null })
    await user.keyboard('{Control>}a{/Control}')
    expect(shown.order).toEqual(['l2', 'l3', 'l1'])
    expect(useSelection.getState().ids.size).toBe(3)
  })

  test.each(['table', 'start', 'miller'])('%s: dropping a link on a sibling of a sorted group changes nothing', (view) => {
    load('title', false, view)
    if (view === 'table') expect(tipText(screen.getAllByRole('button', { name: /^Drag / })[0])).toEqual(expect.not.stringContaining('reorder'))
    const order = () => findGroup(useLibrary.getState().collection, 'g1')!.links.map((l) => l.id)
    const rev = useLibrary.getState().rev
    act(() => onDragEnd({ active: { id: 'l1' }, over: { id: 'l3' } }))
    expect(order()).toEqual(['l1', 'l2', 'l3'])
    expect(useLibrary.getState().rev).toBe(rev)
    expect(screen.getAllByText(/switch the group to Manual to reorder/).length).toBeGreaterThan(0)
  })

  test('a manual group still reorders on a drop', () => {
    load()
    act(() => onDragEnd({ active: { id: 'l1' }, over: { id: 'l3' } }))
    expect(findGroup(useLibrary.getState().collection, 'g1')!.links.map((l) => l.id)).toEqual(['l2', 'l3', 'l1'])
  })
})
