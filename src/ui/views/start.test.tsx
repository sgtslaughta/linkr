import { tipText } from '../tooltip/testkit'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../../sample'
import type { Collection, Link } from '../../model/types'
import { useLibrary } from '../../store/library'
import { StartView } from './StartView'

const DEV = 'g_00000002'
const heads = () => screen.getAllByRole('heading').map((h) => h.textContent)
const T = '2026-03-02T10:00:00.000Z'

function show(edit: (c: Collection) => void = () => {}, groupId: string | null = null) {
  const c = structuredClone(SAMPLE)
  edit(c)
  act(() => useLibrary.getState().load(c))
  render(<StartView collection={c} groupId={groupId} settings={c.settings} />)
  return userEvent.setup()
}

beforeEach(() => void localStorage.clear())
afterEach(() => vi.restoreAllMocks())

test('no group: one column per top-level group, in order', () => {
  show()
  expect(heads()).toEqual(SAMPLE.groups.map((g) => g.name))
})

test('P3-013: a column with subgroups keeps its whole name; the split count is a line of its own', () => {
  show()
  const col = screen.getByRole('region', { name: 'Dev' })
  expect(within(col).getByRole('heading')).toHaveTextContent(/^Dev$/)
  const n = col.querySelector('.start-h > .start-n-split')
  expect(n).toHaveTextContent(/^\d+ here · \d+ in subgroups$/)
  expect(screen.getByRole('region', { name: SAMPLE.groups[0].name }).querySelector('.start-n-split')).toBeNull() // no subgroups: the plain count
})

test('a pinned link adds a first Pinned column', () => {
  show((c) => void (c.groups[0].links[0].pinned = true))
  expect(heads()[0]).toBe('Pinned links')
  expect(heads().slice(1)).toEqual(SAMPLE.groups.map((g) => g.name))
})

test('12 links show, Show n more reveals the rest', async () => {
  const many = (n: number): Link[] => Array.from({ length: n }, (_, i) => ({ id: `x${i}`, url: `https://e.com/${i}`, title: `Item ${i}`, added: T, updated: T }))
  const user = show((c) => void (c.groups[0].links = many(17)))
  const col = screen.getByRole('region', { name: SAMPLE.groups[0].name })
  expect(within(col).getAllByRole('link')).toHaveLength(12)
  await user.click(within(col).getByRole('button', { name: 'Show 5 more' }))
  expect(within(col).getAllByRole('link')).toHaveLength(17)
})

test('clicking a link opens it in a new tab', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = show()
  await user.click(screen.getByRole('link', { name: /GitHub/ }))
  expect(open).toHaveBeenCalledWith('https://github.com/', '_blank', 'noopener,noreferrer')
})

test('a group: In {name} first, then its subgroups', () => {
  show(() => {}, DEV)
  expect(heads()).toEqual(['In Dev', 'Rust', 'Frontend', 'Infra'])
})

test('a heading selects its group; Open all opens the column', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = show(() => {}, DEV)
  await user.click(screen.getByRole('button', { name: 'Rust' }))
  expect(useLibrary.getState().selection.groupId).toBe('g_00000003')
  await user.click(screen.getByRole('button', { name: /Open all.*Rust/ }))
  expect(open).toHaveBeenCalled()
})

test('an unsafe-scheme link is focusable, explained, and never opens', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = show((c) => void (c.groups[0].links[0] = { ...c.groups[0].links[0], url: 'javascript:alert(1)', title: 'Evil' }))
  const bad = screen.getByRole('link', { name: /Evil/ })
  expect(tipText(bad)).toBe('Linkr only opens http, https, ftp, mailto and file links')
  expect(bad).toHaveAttribute('tabindex', '0')
  await user.click(bad)
  expect(open).not.toHaveBeenCalled()
})
