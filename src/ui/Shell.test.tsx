import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { useUi } from '../store/ui'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})

const nav = () => screen.getByRole('navigation', { name: 'Library' })
const list = () => screen.getByRole('grid')

async function openDev() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(nav()).getByRole('treeitem', { name: /^Dev\b/ }))
  return user
}

test('nav shows Dev', () => {
  render(<Shell />)
  expect(within(nav()).getByRole('treeitem', { name: /^Dev\b/ })).toBeInTheDocument()
})

test('clicking Dev lists its links with catalog numbers', async () => {
  await openDev()
  const row = within(list()).getByRole('row', { name: /Rust std docs/ })
  expect(row).toHaveTextContent(/^LR-RS/) // rows lead with the catalog number (P2-005)
  expect(within(list()).getAllByRole('row')).toHaveLength(10)
})

test('clicking a row shows its detail', async () => {
  const user = await openDev()
  await user.click(within(list()).getByRole('row', { name: /Rust std docs/ }))
  const detail = screen.getByRole('complementary', { name: 'Link detail' })
  expect(detail).toHaveTextContent('doc.rust-lang.org')
  expect(detail.querySelector('.short-detail')).toHaveTextContent(/^LR-RS$/)
})

test('j/k move the selection', async () => {
  const user = await openDev()
  await user.keyboard('j')
  expect(within(list()).getByRole('row', { selected: true })).toHaveTextContent('GitHub')
  await user.keyboard('j')
  expect(within(list()).getByRole('row', { selected: true })).toHaveTextContent('Rust std docs')
  await user.keyboard('k')
  expect(within(list()).getByRole('row', { selected: true })).toHaveTextContent('GitHub')
})

test('Enter opens the selected link safely', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await openDev()
  await user.keyboard('jj{Enter}')
  expect(open).toHaveBeenCalledWith('https://doc.rust-lang.org/std/', '_blank', 'noopener,noreferrer')
  expect(screen.getByRole('grid')).toHaveFocus()
  open.mockRestore()
})

test('archived links are hidden', async () => {
  await openDev()
  expect(within(list()).queryByText('Old Rust book')).not.toBeInTheDocument()
})

test('row open button opens the link safely', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  const user = await openDev()
  await user.click(screen.getByRole('button', { name: 'Open Rust std docs' }))
  expect(open).toHaveBeenCalledWith('https://doc.rust-lang.org/std/', '_blank', 'noopener,noreferrer')
  open.mockRestore()
})

test('typing j in the search box leaves the selection unchanged', async () => {
  const user = await openDev()
  await user.keyboard('jjjjj') // Vite, whose description mentions JS
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'j')
  expect(useLibrary.getState().selection.linkId).toBe('l_00000005')
})

test('search clears a selection that is no longer visible', async () => {
  const user = await openDev()
  await user.keyboard('j')
  expect(useLibrary.getState().selection.linkId).toBe('l_00000001')
  await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'vite')
  expect(useLibrary.getState().selection.linkId).toBeNull()
})

describe('open group in tabs', () => {
  afterEach(() => {
    vi.restoreAllMocks()
    localStorage.clear()
  })
  const ok = () => vi.spyOn(window, 'open').mockImplementation(() => ({}) as Window)
  const openAllBtn = () => screen.getByRole('button', { name: 'Open all 15' })

  test('more than 3 asks first; Cancel opens nothing', async () => {
    const open = ok()
    const user = await openDev()
    await user.click(openAllBtn())
    const dlg = screen.getByRole('dialog', { name: 'Open 15 links in new tabs?' })
    expect(dlg).toHaveTextContent('may block')
    await user.click(within(dlg).getByRole('button', { name: 'Cancel' }))
    expect(open).not.toHaveBeenCalled()
    expect(openAllBtn()).toHaveFocus()
  })

  test('confirming opens them all inside the click', async () => {
    const open = ok()
    const user = await openDev()
    await user.click(openAllBtn())
    await user.click(screen.getByRole('button', { name: 'Open 15 tabs' }))
    expect(open).toHaveBeenCalledTimes(15)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  test("Don't ask again is kept on this device", async () => {
    const open = ok()
    const user = await openDev()
    await user.click(openAllBtn())
    await user.click(screen.getByRole('checkbox', { name: "Don't ask again" }))
    await user.click(screen.getByRole('button', { name: 'Open 15 tabs' }))
    expect(open).toHaveBeenCalledTimes(15)
    expect(localStorage.getItem('linkr:open-tabs-no-confirm')).toBe('1')
    await user.click(openAllBtn())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(open).toHaveBeenCalledTimes(30)
  })

  test('key o asks too, but not while typing', async () => {
    const open = ok()
    const user = await openDev()
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'o')
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.clear(screen.getByRole('searchbox', { name: 'Search' }))
    ;(document.activeElement as HTMLElement).blur()
    await user.keyboard('o')
    expect(screen.getByRole('button', { name: 'Open 15 tabs' })).toHaveFocus()
    await user.keyboard('{Enter}')
    expect(open).toHaveBeenCalledTimes(15)
  })

  test('blocked pop-ups show the guide with opened vs blocked', async () => {
    localStorage.setItem('linkr:open-tabs-no-confirm', '1')
    let n = 0
    vi.spyOn(window, 'open').mockImplementation(() => (++n === 1 ? ({}) as Window : null))
    const user = await openDev()
    await user.click(openAllBtn())
    const dlg = screen.getByRole('dialog', { name: 'Pop-ups blocked' })
    expect(dlg).toHaveTextContent('Opened 1 of 15 tabs. Your browser blocked 14.')
    expect(dlg).toHaveTextContent('Firefox')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(openAllBtn()).toHaveFocus()
    await user.click(openAllBtn())
    expect(screen.getByRole('dialog', { name: 'Pop-ups blocked' })).toBeInTheDocument()
  })

  test('Settings turns the question back on', async () => {
    localStorage.setItem('linkr:open-tabs-no-confirm', '1')
    ok()
    const user = await openDev()
    await user.click(screen.getByRole('button', { name: 'Library' }))
    await user.click(screen.getByRole('menuitem', { name: 'Settings…' }))
    const sw = screen.getByRole('switch', { name: 'Ask before opening many tabs' })
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(sw)
    expect(localStorage.getItem('linkr:open-tabs-no-confirm')).toBeNull()
    await user.keyboard('{Escape}')
    await user.click(openAllBtn())
    expect(screen.getByRole('dialog', { name: 'Open 15 links in new tabs?' })).toBeInTheDocument()
  })

  test('blocked storage: still asks, and opening still works', async () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied')
    })
    const open = ok()
    const user = await openDev()
    await user.click(openAllBtn())
    await user.click(screen.getByRole('checkbox', { name: "Don't ask again" }))
    await user.click(screen.getByRole('button', { name: 'Open 15 tabs' }))
    expect(open).toHaveBeenCalledTimes(15)
  })

  test('shortcuts are inert and Tab is trapped while the dialog is open', async () => {
    localStorage.setItem('linkr:open-tabs-no-confirm', '1')
    const open = vi.spyOn(window, 'open').mockReturnValue(null)
    const user = await openDev()
    await user.click(openAllBtn())
    expect(open).toHaveBeenCalledTimes(15)
    await user.keyboard('o')
    await user.keyboard('/')
    expect(open).toHaveBeenCalledTimes(15)
    expect(screen.getByRole('searchbox', { name: 'Search' })).not.toHaveFocus()
    const done = screen.getByRole('button', { name: 'Done' })
    const close = screen.getByRole('button', { name: 'Close' })
    expect(done).toHaveFocus()
    await user.tab()
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
    await user.tab()
    expect(close).toHaveFocus()
    await user.tab({ shift: true })
    expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()
  })
})

test('a dialog open when the Shell unmounts does not survive it', () => {
  const { unmount } = render(<Shell />)
  act(() => useUi.getState().openDialog('import'))
  unmount()
  expect(useUi.getState().dialog).toBeNull()
})
