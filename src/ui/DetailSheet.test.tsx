import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { findLink } from '../model/tree'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { closeDetails, useDetailSheet } from './sheetState'
import { selection } from './selection/store'
import { Shell } from './Shell'

const DEV = 'g_00000002'
const RS = 'l_00000002' // Rust std docs, with notes
const GH = 'l_00000001'
const lib = () => useLibrary.getState()
const sheet = () => screen.queryByRole('dialog', { name: 'Link details' })

/** The pane's breakpoint (min-width: 1100px) met or not; jsdom has no matchMedia of its own. `resize` crosses it. */
let wideNow = false
const listeners = new Set<() => void>()
function media(wide: boolean) {
  wideNow = wide
  window.matchMedia = ((q: string) => ({
    get matches() {
      return wideNow && /min-width/.test(q)
    },
    media: q,
    addEventListener: (_: string, fn: () => void) => listeners.add(fn),
    removeEventListener: (_: string, fn: () => void) => listeners.delete(fn),
  }) as unknown as MediaQueryList) as typeof window.matchMedia
}
const resize = (wide: boolean) => act(() => ((wideNow = wide), listeners.forEach((fn) => fn())))
/** A finger tap on a row body (mouse clicks only select). */
const tap = (el: HTMLElement) => {
  fireEvent.pointerDown(el, { pointerType: 'touch', button: 0 })
  fireEvent.pointerUp(el, { pointerType: 'touch', button: 0 })
  fireEvent.click(el)
}

function shell(wide = false) {
  media(wide)
  act(() => {
    const c = structuredClone(SAMPLE)
    findLink(c, RS)!.link.notes = '**Key** point'
    lib().load(c)
    lib().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}
const row = (id: string) => document.getElementById(`row-${id}`)!

beforeEach(() => {
  act(() => selection.clear())
  closeDetails()
})
afterEach(() => {
  vi.restoreAllMocks()
  listeners.clear()
  delete (window as { matchMedia?: unknown }).matchMedia
})

test('narrow: a touch tap on a row opens its details as a sheet, same content and actions', async () => {
  shell()
  tap(row(RS))
  const dlg = sheet()!
  expect(dlg).toBeInTheDocument()
  expect(within(dlg).getByRole('heading', { name: 'Rust std docs' })).toBeInTheDocument()
  expect(within(dlg).getByText('Key').tagName).toBe('STRONG')
  for (const name of ['Open', 'Edit link', 'Move to…', 'Move to Trash']) expect(within(dlg).getByRole('button', { name })).toBeInTheDocument()
})

test('narrow: j/k move the cursor without opening; i opens; Esc closes and focus goes back', async () => {
  const user = shell()
  const list = screen.getByRole('listbox')
  list.focus()
  await user.keyboard('jj')
  expect(lib().selection.linkId).toBeTruthy()
  expect(sheet()).toBeNull()
  await user.keyboard('i')
  expect(sheet()).toBeInTheDocument()
  await user.keyboard('{Escape}') // closes the autofocused Close button's tooltip first
  expect(sheet()).toBeInTheDocument()
  await user.keyboard('{Escape}')
  expect(sheet()).toBeNull()
  expect(document.activeElement).toBe(list)
})

test('narrow: the Close button closes; Edit closes the sheet and opens the form', async () => {
  const user = shell()
  tap(row(RS))
  await user.click(within(sheet()!).getByRole('button', { name: 'Close' }))
  expect(sheet()).toBeNull()
  tap(row(RS))
  await user.click(within(sheet()!).getByRole('button', { name: 'Edit link' }))
  expect(sheet()).toBeNull()
  expect(screen.getByRole('dialog', { name: /Edit link/ })).toBeInTheDocument()
})

test('narrow: a mouse click only selects; a double-click opens the link; a drag back onto its row opens nothing', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = shell()
  await user.click(row(RS))
  expect(lib().selection.linkId).toBe(RS)
  expect(sheet()).toBeNull()
  await user.dblClick(row(GH))
  expect(open).toHaveBeenCalledWith(findLink(lib().collection, GH)!.link.url, '_blank', 'noopener,noreferrer')
  expect(sheet()).toBeNull()
  fireEvent.pointerDown(row(RS), { pointerType: 'mouse', button: 0, clientX: 10, clientY: 10 })
  fireEvent.pointerMove(row(RS), { pointerType: 'mouse', clientX: 40, clientY: 10 })
  fireEvent.pointerUp(row(RS), { pointerType: 'mouse', button: 0, clientX: 12, clientY: 10 })
  fireEvent.click(row(RS))
  expect(sheet()).toBeNull()
})

test('narrow: the sheet closes when the window widens past the pane breakpoint', () => {
  shell()
  tap(row(RS))
  expect(sheet()).toBeInTheDocument()
  resize(true)
  expect(sheet()).toBeNull()
  expect(useDetailSheet.getState().open).toBe(false)
})

test('narrow: Move to and Trash close the sheet before their own step', async () => {
  const user = shell()
  tap(row(RS))
  await user.click(within(sheet()!).getByRole('button', { name: 'Move to…' }))
  expect(sheet()).toBeNull()
  expect(screen.getByRole('dialog', { name: /Move .*to/ })).toBeInTheDocument()
  await user.keyboard('{Escape}')
  tap(row(RS))
  let openWhenTrashed: boolean | null = null
  const stop = useLibrary.subscribe((s) => {
    if (openWhenTrashed === null && !findLink(s.collection, RS)) openWhenTrashed = useDetailSheet.getState().open
  })
  await user.click(within(sheet()!).getByRole('button', { name: 'Move to Trash' }))
  const confirm = screen.queryByRole('dialog', { name: /Trash/ })
  if (confirm) await user.click(within(confirm).getByRole('button', { name: 'Move to Trash' }))
  stop()
  expect(openWhenTrashed).toBe(false)
  expect(sheet()).toBeNull()
})

test('narrow: the row menu offers Details, naming its key', async () => {
  const user = shell()
  fireEvent.contextMenu(row(GH))
  const item = await screen.findByRole('menuitem', { name: /Details/ })
  expect(item.getAttribute('title')).toMatch(/\(i\)/)
  await user.click(item)
  expect(within(sheet()!).getByRole('heading', { name: 'GitHub' })).toBeInTheDocument()
})

test('wide: the pane shows the link; a click never opens a sheet and the menu has no Details', async () => {
  shell(true)
  tap(row(RS))
  expect(sheet()).toBeNull()
  expect(useDetailSheet.getState().open).toBe(false)
  fireEvent.contextMenu(row(GH))
  expect(screen.queryByRole('menuitem', { name: /Details/ })).toBeNull()
})

test('the sheet closes by itself when its link goes to Trash', async () => {
  shell()
  tap(row(RS))
  expect(sheet()).toBeInTheDocument()
  act(() => lib().edit((d) => void d.groups.forEach((g) => (g.links = g.links.filter((l) => l.id !== RS)))))
  expect(sheet()).toBeNull()
  expect(useDetailSheet.getState().open).toBe(false)
})
