import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../../model/tree'
import type { Collection, Link } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { onDragEnd } from '../Dnd'
import { useSelection } from '../selection/store'
import { Shell } from '../Shell'
import { parseSections, reloadSections, SECTIONS_KEY, SECTIONS_MAX, setSections, useSections } from './startSections'
import { railColor } from './StartSection'

const l = (n: number) => `l_${n.toString(36).padStart(8, '0')}`
const g = (n: number) => `g_${n.toString(36).padStart(8, '0')}`
const lib = () => useLibrary.getState()
const groupOf = (id: string) => findLink(lib().collection, id)?.group.name
const T = '2026-03-02T10:00:00.000Z'
const many = (pre: string, n: number): Link[] => Array.from({ length: n }, (_, i) => ({ id: `${pre}${i}`, url: `https://e.com/${pre}${i}`, title: `${pre} ${i}`, added: T, updated: T }))
const dev = () => screen.getByRole('region', { name: 'Dev' })
const head = (name: string) => within(dev()).getByRole('button', { name: new RegExp(`^${name},`) })
const shown = (name: string) => within(dev()).queryByRole('link', { name: new RegExp(`^${name}`) })

function open(edit: (c: Collection) => void = () => {}) {
  const c = structuredClone(SAMPLE)
  c.settings.view = 'start'
  edit(c)
  act(() => {
    lib().load(c)
    lib().select({ groupId: null, linkId: null })
    useSelection.setState({ ids: new Set(), anchor: null })
  })
  render(<Shell />)
  return userEvent.setup()
}

beforeEach(() => {
  localStorage.clear()
  reloadSections()
  useViewPrefs.setState({ cache: {} })
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => vi.restoreAllMocks())

test('parseSections: only own id → boolean entries survive, capped to the newest', () => {
  expect(parseSections('nope{')).toEqual(new Map())
  expect(parseSections('[1]')).toEqual(new Map())
  const m = parseSections('{"__proto__": true, "g_1": false, "bad id!": true, "g_2": "yes", "constructor": true}')
  expect([...m]).toEqual([['__proto__', true], ['g_1', false], ['constructor', true]])
  expect(({} as Record<string, unknown>).g_1).toBeUndefined()
  const big = Object.fromEntries(Array.from({ length: SECTIONS_MAX + 20 }, (_, i) => [`g${i}`, true]))
  const kept = parseSections(JSON.stringify(big))
  expect(kept.size).toBe(SECTIONS_MAX)
  expect(kept.has('g0')).toBe(false)
  expect(kept.has(`g${SECTIONS_MAX + 19}`)).toBe(true)
})

test('subgroups are sections in their column: a header button with its count, open, controlling its list', () => {
  open()
  const rust = head('Rust')
  expect(rust).toHaveAttribute('aria-expanded', 'true')
  expect(rust).toHaveTextContent('2')
  const body = document.getElementById(rust.getAttribute('aria-controls')!)!
  expect(within(body).getByRole('link', { name: /^The Rust Book/ })).toBeInTheDocument()
})

test('deep sections and big ones start shut; shut sections hide their links', () => {
  open((c) => {
    const rust = c.groups[1].groups[0]
    rust.groups.push({ id: 'g_async', name: 'Async', links: many('as', 2), groups: [], added: T, updated: T })
    c.groups[1].groups[1].links.push(...many('fe', 8)) // Frontend: 10 links
  })
  expect(head('Async')).toHaveAttribute('aria-expanded', 'false')
  expect(shown('as 0')).toBeNull()
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'false')
  expect(shown('React')).toBeNull()
  expect(head('Infra')).toHaveAttribute('aria-expanded', 'true')
})

test('a toggle is remembered on this device', async () => {
  const user = open()
  await user.click(head('Frontend'))
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'false')
  expect(shown('React')).toBeNull()
  expect(JSON.parse(localStorage.getItem(SECTIONS_KEY)!)).toEqual({ [g(4)]: false })
  document.body.replaceChildren()
  act(() => reloadSections())
  open()
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'false')
})

test('keys: ArrowLeft shuts a focused section, ArrowRight opens it', async () => {
  const user = open()
  head('Frontend').focus()
  await user.keyboard('{ArrowLeft}')
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'false')
  await user.keyboard('{ArrowRight}')
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'true')
})

test('one column toggle: Collapse all, then Expand all', async () => {
  const user = open()
  await user.click(within(dev()).getByRole('button', { name: 'Collapse all in Dev' }))
  for (const n of ['Rust', 'Frontend', 'Infra']) expect(head(n)).toHaveAttribute('aria-expanded', 'false')
  await user.click(within(dev()).getByRole('button', { name: 'Expand all in Dev' }))
  for (const n of ['Rust', 'Frontend', 'Infra']) expect(head(n)).toHaveAttribute('aria-expanded', 'true')
})

test('shut sections are off screen for j/k and Ctrl+A', async () => {
  const user = open()
  await user.click(head('Frontend'))
  act(() => lib().select({ linkId: l(31) })) // docs.rs, last in Rust
  screen.getByRole('main').focus()
  await user.keyboard('j')
  expect(lib().selection.linkId).toBe(l(50)) // Infra's Cloudflare: Frontend is skipped
  await user.keyboard('{Control>}a{/Control}')
  expect(useSelection.getState().ids.has(l(40))).toBe(false)
  expect(useSelection.getState().ids.has(l(50))).toBe(true)
})

test('a section is its group: a drop on its header moves the link into the subgroup', () => {
  open()
  act(() => onDragEnd({ active: { id: l(1) }, over: { id: `group:${g(4)}@start` } }))
  expect(groupOf(l(1))).toBe('Frontend')
})

// jsdom has no layout: the Dev column at x 250; rows stacked from 40; section headers far below them
const rect = (top: number, left: number, width: number, height: number) => ({ top, left, width, height, bottom: top + height, right: left + width, x: left, y: top, toJSON: () => ({}) }) as DOMRect
function layout() {
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const heads = [...document.querySelectorAll('.start-sec-h')]
    if (heads.includes(this)) return rect(700 + heads.indexOf(this) * 40, 250, 240, 40)
    const row = this.closest('.start-link')
    if (row) return rect(40 + [...document.querySelectorAll('.start-link')].indexOf(row) * 32, 250, 240, 32)
    return rect(-1000, -1000, 1, 1)
  })
}
const press = (el: Element, x: number, y: number) => act(() => void fireEvent.mouseDown(el, { button: 0, clientX: x, clientY: y }))
const move = (x: number, y: number) => act(() => void fireEvent.mouseMove(document, { clientX: x, clientY: y }))

test('mouse: dropped on a section header, a link moves into it; a shut header opens while hovered', async () => {
  const user = open()
  await user.click(head('Frontend'))
  layout()
  const github = within(dev()).getByRole('link', { name: /^GitHub/ }).closest('li')!
  const at = head('Frontend').getBoundingClientRect()
  press(github, 300, 50)
  move(310, 50)
  move(at.left + 20, at.top + 10)
  await act(() => new Promise((r) => setTimeout(r, 700)))
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'true')
  // the drag's opening is for the drag only: not saved, and shut again once it ends
  expect(JSON.parse(localStorage.getItem(SECTIONS_KEY)!)).toEqual({ [g(4)]: false })
  act(() => void fireEvent.mouseUp(document, { clientX: at.left + 20, clientY: at.top + 10 }))
  expect(groupOf(l(1))).toBe('Frontend')
  expect(head('Frontend')).toHaveAttribute('aria-expanded', 'false')
})

test('saving keeps the newest SECTIONS_MAX choices', () => {
  setSections(Array.from({ length: SECTIONS_MAX + 10 }, (_, i) => `g${i}`), true)
  const saved = Object.keys(JSON.parse(localStorage.getItem(SECTIONS_KEY)!))
  expect(saved).toHaveLength(SECTIONS_MAX)
  expect(saved[0]).toBe('g10')
  expect(useSections.getState().open.size).toBe(SECTIONS_MAX)
})

test('a column folded in the phone layout is off screen there, and back once the list is wide again', async () => {
  // every observer hears the width (the view also has its masonry observer)
  const cbs: ResizeObserverCallback[] = []
  const report = (w: number) => cbs.forEach((cb) => cb([{ contentRect: { width: w } } as ResizeObserverEntry], {} as never))
  vi.stubGlobal('ResizeObserver', class {
    constructor(cb: ResizeObserverCallback) {
      cbs.push(cb)
    }
    observe() {}
    disconnect() {}
    unobserve() {}
  })
  const user = open()
  act(() => report(390))
  await user.click(within(dev()).getByRole('button', { name: 'Collapse Dev' }))
  screen.getByRole('main').focus()
  await user.keyboard('{Control>}a{/Control}')
  expect(useSelection.getState().ids.has(l(1))).toBe(false)
  act(() => useSelection.setState({ ids: new Set(), anchor: null }))
  act(() => report(900))
  await user.keyboard('{Control>}a{/Control}')
  expect(useSelection.getState().ids.has(l(1))).toBe(true)
  vi.unstubAllGlobals()
})

test("the depth rail takes the group's colour when it reads on the ground (3:1), else a neutral token", () => {
  expect(railColor('#e4002b', '#F7F7F5')).toBe('#e4002b')
  expect(railColor('#f8f8f8', '#F7F7F5')).toBe('var(--fg-3)')
  expect(railColor('#f8f8f8', '#000000')).toBe('#f8f8f8')
  expect(railColor('red;}', '#F7F7F5')).toBe('var(--fg-3)')
  expect(railColor(undefined, '#F7F7F5')).toBe('var(--fg-3)')
  open((c) => {
    c.groups[1].groups[0].color = '#e4002b' // Rust
    c.groups[1].groups[2].color = 'red;}' // Infra: not a colour
  })
  const rail = (n: string) => document.getElementById(head(n).getAttribute('aria-controls')!)!.style.getPropertyValue('--rail')
  expect(rail('Rust')).toBe('#e4002b')
  expect(rail('Infra')).toBe('var(--fg-3)')
  expect(rail('Frontend')).toBe('var(--fg-3)')
})
