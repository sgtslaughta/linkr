import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../../sample'
import { MillerView } from './MillerView'
import { millerColumns, pathTo } from './miller'

const DEV = 'g_00000002'
const RUST = 'g_00000003'
const FRONT = 'g_00000004'
const BOOK = 'l_0000000u'
const DOCSRS = 'l_0000000v'

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => (vi.restoreAllMocks(), vi.unstubAllGlobals()))

test('millerColumns: root only', () => {
  const cols = millerColumns(SAMPLE, [])
  expect(cols).toHaveLength(1)
  expect(cols[0].groups.map((g) => g.id)).toEqual(SAMPLE.groups.map((g) => g.id))
  expect(cols[0].links).toEqual([])
})

test('millerColumns: path adds a column per id; last lists live links', () => {
  const cols = millerColumns(SAMPLE, [DEV, RUST])
  expect(cols).toHaveLength(3)
  expect(cols[0].selected).toBe(DEV)
  expect(cols[1].selected).toBe(RUST)
  expect(cols[1].parentId).toBe(DEV)
  expect(cols[2].links.map((l) => l.title)).toEqual(['The Rust Book', 'docs.rs'])
  expect(millerColumns(SAMPLE, [DEV, 'nope'])).toHaveLength(2)
})

test('nothing chosen: the space beside the columns says what to do (P1-036)', () => {
  const { rerender } = render(<MillerView collection={SAMPLE} path={[]} onPath={() => {}} selectedLinkId={null} onSelectLink={() => {}} />)
  expect(screen.getByText('Choose a group to see its links')).toBeInTheDocument()
  rerender(<MillerView collection={SAMPLE} path={[DEV, RUST]} onPath={() => {}} selectedLinkId={null} onSelectLink={() => {}} />)
  expect(screen.queryByText('Choose a group to see its links')).toBeNull()
})

test('pathTo: ancestors then the group', () => {
  expect(pathTo(SAMPLE, RUST)).toEqual([DEV, RUST])
  expect(pathTo(SAMPLE, null)).toEqual([])
  expect(pathTo(SAMPLE, 'nope')).toEqual([])
})

function show(path: string[], over: Partial<Parameters<typeof MillerView>[0]> = {}) {
  const props = { collection: SAMPLE, path, onPath: vi.fn(), selectedLinkId: null, onSelectLink: vi.fn(), ...over }
  render(<MillerView {...props} />)
  return { ...props, user: userEvent.setup() }
}
const opt = (list: string, name: string) => within(screen.getByRole('grid', { name: list })).getByRole('row', { name })

test('each column is a named listbox; the path is selected', () => {
  show([DEV])
  expect(screen.getAllByRole('grid').map((l) => l.getAttribute('aria-label'))).toEqual(['Library', 'Dev'])
  expect(opt('Library', 'Dev')).toHaveAttribute('aria-selected', 'true')
  expect(opt('Dev', 'Rust')).toBeInTheDocument()
})

test('P3-047: a group row shows a folder icon and its own link count, like the sidebar', () => {
  show([DEV])
  const dev = opt('Library', 'Dev')
  expect(dev.querySelector('svg.lucide-folder')).not.toBeNull()
  expect(dev.querySelector('.miller-n')).toHaveTextContent(/^\d+$/)
})

test('ArrowRight enters the group; ArrowLeft goes back', async () => {
  const { user, onPath } = show([DEV])
  opt('Library', 'Dev').focus()
  await user.keyboard('{ArrowRight}')
  expect(onPath).toHaveBeenLastCalledWith([DEV, RUST])
  opt('Dev', 'Frontend').focus()
  await user.keyboard('{ArrowLeft}')
  expect(onPath).toHaveBeenLastCalledWith([DEV])
})

test('ArrowDown moves focus and selects the group', async () => {
  const { user, onPath } = show([DEV, RUST])
  opt('Dev', 'Rust').focus()
  await user.keyboard('{ArrowDown}')
  expect(onPath).toHaveBeenLastCalledWith([DEV, FRONT])
  expect(opt('Dev', 'Frontend')).toHaveFocus()
})

test('Enter on a safe link opens it; click selects it', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const { user, onSelectLink } = show([DEV, RUST])
  const book = opt('Rust', 'The Rust Book')
  await user.click(book)
  expect(onSelectLink).toHaveBeenCalledWith(BOOK)
  await user.keyboard('{Enter}')
  expect(open).toHaveBeenCalledWith('https://doc.rust-lang.org/book/', '_blank', 'noopener,noreferrer')
})

test('an unsafe link never opens and is marked disabled', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const c = structuredClone(SAMPLE)
  c.groups[1].groups[0].links[0].url = 'javascript:alert(1)'
  const { user } = show([DEV, RUST], { collection: c })
  const bad = opt('Rust', 'The Rust Book')
  expect(bad).toHaveAttribute('aria-disabled', 'true')
  bad.focus()
  await user.keyboard('{Enter}')
  expect(open).not.toHaveBeenCalled()
})

test('the selected link is marked', () => {
  show([DEV, RUST], { selectedLinkId: DOCSRS })
  expect(opt('Rust', 'docs.rs')).toHaveAttribute('aria-selected', 'true')
  expect(opt('Rust', 'The Rust Book')).toHaveAttribute('aria-selected', 'false')
})

test('phones: only the last column, with a back control', async () => {
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: ResizeObserverCallback) {}
    observe(el: Element) { this.cb([{ target: el, contentRect: { width: 390 } } as ResizeObserverEntry], this as never) }
    disconnect() {}
    unobserve() {}
  })
  const { user, onPath } = show([DEV, RUST])
  expect(screen.getAllByRole('grid')).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Back to Dev' }))
  expect(onPath).toHaveBeenCalledWith([DEV])
})

const phone = () =>
  vi.stubGlobal('ResizeObserver', class {
    constructor(private cb: ResizeObserverCallback) {}
    observe(el: Element) { this.cb([{ target: el, contentRect: { width: 390 } } as ResizeObserverEntry], this as never) }
    disconnect() {}
    unobserve() {}
  })

test('ArrowLeft from a link only moves focus: the path and chosen link stay', async () => {
  const { user, onPath } = show([DEV, RUST], { selectedLinkId: BOOK })
  opt('Rust', 'The Rust Book').focus()
  await user.keyboard('{ArrowLeft}')
  expect(onPath).not.toHaveBeenCalled()
  expect(opt('Dev', 'Rust')).toHaveFocus()
})

test('ArrowRight keeps a deeper selection', async () => {
  const { user, onPath } = show([DEV, FRONT])
  opt('Library', 'Dev').focus()
  await user.keyboard('{ArrowRight}')
  expect(onPath).not.toHaveBeenCalled()
  expect(opt('Dev', 'Frontend')).toHaveFocus()
})

test('phones: ArrowLeft goes back a column', async () => {
  phone()
  const { user, onPath } = show([DEV, RUST])
  opt('Rust', 'docs.rs').focus()
  await user.keyboard('{ArrowLeft}')
  expect(onPath).toHaveBeenCalledWith([DEV])
})

test('re-rendering with an equal path does not snap the scroll back', () => {
  const props = { collection: SAMPLE, onPath: vi.fn(), selectedLinkId: null, onSelectLink: vi.fn() }
  vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockReturnValue(500)
  const { container, rerender } = render(<MillerView {...props} path={[DEV, RUST]} />)
  const el = container.querySelector('.miller') as HTMLElement
  expect(el.scrollLeft).toBe(500)
  el.scrollLeft = 0
  rerender(<MillerView {...props} path={[DEV, RUST]} />)
  expect(el.scrollLeft).toBe(0)
})
