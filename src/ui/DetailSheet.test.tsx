import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, test } from 'vitest'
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

/** The pane's breakpoint (min-width: 1100px) met or not; jsdom has no matchMedia of its own. */
function media(wide: boolean) {
  window.matchMedia = ((q: string) => ({ matches: wide && /min-width/.test(q), media: q, addEventListener() {}, removeEventListener() {} }) as unknown as MediaQueryList) as typeof window.matchMedia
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
  delete (window as { matchMedia?: unknown }).matchMedia
})

test('narrow: a tap on a row opens its details as a sheet, same content and actions', async () => {
  const user = shell()
  await user.click(row(RS))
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
  await user.keyboard('{Escape}')
  expect(sheet()).toBeNull()
  expect(document.activeElement).toBe(list)
})

test('narrow: the Close button closes; Edit closes the sheet and opens the form', async () => {
  const user = shell()
  await user.click(row(RS))
  await user.click(within(sheet()!).getByRole('button', { name: 'Close' }))
  expect(sheet()).toBeNull()
  await user.click(row(RS))
  await user.click(within(sheet()!).getByRole('button', { name: 'Edit link' }))
  expect(sheet()).toBeNull()
  expect(screen.getByRole('dialog', { name: /Edit link/ })).toBeInTheDocument()
})

test('narrow: the row menu offers Details', async () => {
  const user = shell()
  fireEvent.contextMenu(row(GH))
  await user.click(await screen.findByRole('menuitem', { name: /Details/ }))
  expect(within(sheet()!).getByRole('heading', { name: 'GitHub' })).toBeInTheDocument()
})

test('wide: the pane shows the link; a click never opens a sheet and the menu has no Details', async () => {
  const user = shell(true)
  await user.click(row(RS))
  expect(sheet()).toBeNull()
  expect(useDetailSheet.getState().open).toBe(false)
  fireEvent.contextMenu(row(GH))
  expect(screen.queryByRole('menuitem', { name: /Details/ })).toBeNull()
})

test('the sheet closes by itself when its link goes to Trash', async () => {
  const user = shell()
  await user.click(row(RS))
  expect(sheet()).toBeInTheDocument()
  act(() => lib().edit((d) => void d.groups.forEach((g) => (g.links = g.links.filter((l) => l.id !== RS)))))
  expect(sheet()).toBeNull()
  expect(useDetailSheet.getState().open).toBe(false)
})
