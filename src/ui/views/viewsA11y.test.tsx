import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, test } from 'vitest'
import { expectNoA11yViolations } from '../../e2e/a11y'
import type { Collection, Link } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { useViewPrefs } from '../../views/viewPrefs'
import { DndShell } from '../Dnd'
import { Shell } from '../Shell'
import { LinkTiles } from './LinkTiles'

const DEV = 'g_00000002'
const T = '2026-01-01T00:00:00.000Z'
type Edit = (c: Collection) => void
const view = (v: string, style?: string): Edit => (c) => {
  c.settings.view = v as Collection['settings']['view']
  if (style) (c.settings as { theme?: unknown }).theme = { layout: { cardStyle: style } }
}

function open(edit: Edit) {
  const c = structuredClone(SAMPLE)
  edit(c)
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: DEV, linkId: 'l_00000001' })
  })
  render(<Shell />)
  return userEvent.setup()
}

beforeEach(() => {
  localStorage.clear()
  useViewPrefs.setState({ cache: {} })
})

// Link rows hold their own link and buttons: rows of a grid (gridcells may hold controls), never listbox options.
describe('every view passes axe, with a selected link', () => {
  test.each([
    ['Cards, tile', view('cards', 'tile')],
    ['Cards, icon', view('cards', 'icon')],
    ['Cards, preview', view('cards', 'preview')],
    ['Table', view('table')],
    ['Columns (start)', view('start')],
    ['Start (miller)', view('miller')],
  ])('%s', async (_name, edit) => {
    open(edit)
    await expectNoA11yViolations(screen.getByRole('main'))
  })

  test('Cards grouped by domain (lens buckets)', async () => {
    const user = open(view('cards'))
    await user.selectOptions(screen.getByRole('combobox', { name: 'Group by' }), 'domain')
    const [first] = screen.getAllByRole('rowgroup')
    // each row says which bucket it is in (a rowgroup's name is rarely read when focus enters it)
    const row = within(first).getAllByRole('row')[0]
    expect(row).toHaveAccessibleDescription(first.querySelector('.bucket-t')!.textContent!)
    await expectNoA11yViolations(screen.getByRole('main'))
  })

  test('search results', async () => {
    const user = open(view('cards'))
    await user.type(screen.getByRole('searchbox', { name: 'Search' }), 'rust')
    await screen.findByRole('heading', { level: 1, name: /rust/i })
    await expectNoA11yViolations(screen.getByRole('main'))
  })

  test('windowed Cards (thousands of links)', async () => {
    const links: Link[] = Array.from({ length: 3000 }, (_, i) => ({ id: `l_${i}`, url: `https://s${i % 9}.example/${i}`, title: `Link ${i}`, added: T, updated: T }))
    render(
      <DndShell>
        <div className="cards">
          <LinkTiles links={links} settings={SAMPLE.settings} selectedId="l_5" onSelect={() => {}} style="tile" fields={['icon', 'domain', 'tags']} canDrag />
        </div>
      </DndShell>,
    )
    const grid = screen.getByRole('grid')
    expect(grid).toHaveAttribute('aria-rowcount', '3000')
    await expectNoA11yViolations(grid)
  })
})
