import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import type { Collection } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import type { Layout, ThemeId } from '../../theme/types'
import { Shell } from '../Shell'
import { gridStep } from './gridStep'
import { notesSnippet } from './cardText'

const DEV = 'g_00000002'
const RS = 'l_00000002' // desc, notes, two tags, dates
const GH = 'l_00000001'
const dev = SAMPLE.groups.find((g) => g.id === DEV)!
const visible = dev.links.filter((l) => !l.archived)

function shell(edit: (c: Collection) => void = () => {}) {
  const c = structuredClone(SAMPLE)
  edit(c)
  act(() => {
    useLibrary.getState().load(c)
    useLibrary.getState().select({ groupId: DEV, linkId: null })
  })
  render(<Shell />)
  return userEvent.setup()
}
const withLayout = (l: Partial<Layout>, base?: ThemeId) => (c: Collection) => void (c.settings.theme = base ? { base, layout: l } : { layout: l })
const card = (id = RS) => document.getElementById(`row-${id}`)!

beforeEach(() => localStorage.clear())
afterEach(() => window.history.replaceState(null, '', '/'))

describe('the Cards view always renders cards', () => {
  test.each(['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow'] as const)('%s', (base) => {
    shell(withLayout({}, base))
    const list = screen.getByRole('listbox')
    expect(list).toHaveClass('tiles')
    expect(list.querySelectorAll('li.tile[role="option"]')).toHaveLength(visible.length)
    expect(document.querySelector('.row, .cols')).toBeNull()
  })

  test("an old cardStyle 'list' still means cards", () => {
    shell(withLayout({ cardStyle: 'list' }))
    expect(screen.getByRole('listbox')).toHaveClass('tiles')
  })
})

describe('density drives what a card shows', () => {
  test('compact: icon, title, domain; tags as dots; no description, type or short name', () => {
    shell(withLayout({ density: 'compact' }))
    const c = card()
    expect(screen.getByRole('listbox')).toHaveAttribute('data-density', 'compact')
    expect(c.querySelector('.fav')).not.toBeNull()
    expect(c).toHaveTextContent('Rust std docs')
    expect(c).toHaveTextContent('doc.rust-lang.org')
    expect(c.querySelector('.tile-desc, .tile-sh, .tile-ty, .chip, .tag')).toBeNull()
    expect(within(c).getByRole('img', { name: 'Tags: dev/rust, reference' })).toHaveClass('tile-dots')
  })

  test('comfortable (default): + description, type, tag chips or strips, short name', () => {
    shell()
    const c = card()
    expect(screen.getByRole('listbox')).toHaveAttribute('data-density', 'comfortable')
    expect(c.querySelector('.tile-desc')).toHaveTextContent('Standard library API reference')
    expect(c.querySelector('.tile-ty')).toHaveTextContent(/docs/i)
    expect(c.querySelector('.tile-sh')).toHaveTextContent('RS')
    expect(c).toHaveTextContent('dev/rust')
    expect(c.querySelector('.tile-dots, .tile-notes, .tile-dates, img.tile-preview')).toBeNull()
  })

  test('comfortable: a pinned link carries a labelled pin mark', () => {
    shell((c) => {
      withLayout({})(c)
      c.groups[1].links[0].pinned = true
    })
    expect(within(card(GH)).getByRole('img', { name: 'Pinned' })).toBeInTheDocument()
    expect(within(card()).queryByRole('img', { name: 'Pinned' })).toBeNull()
  })

  test('spacious: + preview image (https or data: only), notes snippet, dates', () => {
    shell((c) => {
      withLayout({ density: 'spacious' })(c)
      const ls = c.groups[1].links
      ls[0].preview = 'https://example.com/shot.png'
      ls[1].preview = 'data:image/png;base64,AAAA'
      ls[2].preview = 'http://example.com/plain.png'
      ls[3].preview = 'javascript:alert(1)'
    })
    const img = (id: string) => card(id).querySelector('img.tile-preview')
    expect(img(GH)).toHaveAttribute('src', 'https://example.com/shot.png')
    expect(img(GH)).toHaveAttribute('loading', 'lazy')
    expect(img(GH)).toHaveAttribute('alt', '')
    expect(img(RS)).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    expect(img('l_00000003')).toBeNull()
    expect(img('l_00000004')).toBeNull()
    expect(card().querySelector('.tile-notes')).toHaveTextContent('Use ?search= to jump straight to a type.')
    const dates = card().querySelector('.tile-dates')!
    expect(dates).toHaveTextContent('Added 2026-03-02')
    expect(dates).toHaveTextContent('Updated 2026-11-18')
  })

  test('the theme cardFields filter what the density allows', () => {
    shell(withLayout({ density: 'spacious', cardFields: ['icon', 'domain'] }))
    const c = card()
    expect(c).toHaveTextContent('doc.rust-lang.org')
    expect(c.querySelector('.tile-desc, .tile-sh, .tile-ty, .tile-dates, .tags, .tile-dots')).toBeNull()
  })

  test('every card keeps its Open, Move and Drag buttons', () => {
    shell()
    const c = card()
    expect(within(c).getByRole('button', { name: 'Open Rust std docs' })).toBeInTheDocument()
    expect(within(c).getByRole('button', { name: 'Move Rust std docs to…' })).toBeInTheDocument()
    expect(within(c).getByRole('button', { name: 'Drag Rust std docs' })).toBeInTheDocument()
  })
})

describe('notesSnippet', () => {
  test('strips markdown to plain text, first lines only', () => {
    expect(notesSnippet('# Title\n\n- **bold** and _em_ with `code`\n> a [link](https://x.test) here\n\n```js\nx()\n```\nfour\nfive')).toBe(
      'Title · bold and em with code · a link here',
    )
    expect(notesSnippet('')).toBe('')
    expect(notesSnippet(undefined)).toBe('')
    expect(notesSnippet('![shot](a.png) <b>hi</b>')).toBe('hi')
  })
})

describe('gridStep: Up/Down by the laid-out column count', () => {
  // 3 columns, 7 cards: rows [0 1 2] [3 4 5] [6]
  const grid = Array.from({ length: 7 }, (_, i) => ({ x: (i % 3) * 100, y: Math.floor(i / 3) * 80 }))
  test('down and up move a whole row', () => {
    expect(gridStep(grid, 1, 1)).toBe(4)
    expect(gridStep(grid, 4, -1)).toBe(1)
  })
  test('into a short last row: the nearest card; past the edges: stays', () => {
    expect(gridStep(grid, 5, 1)).toBe(6)
    expect(gridStep(grid, 6, 1)).toBe(6)
    expect(gridStep(grid, 0, -1)).toBe(0)
  })
  test('nothing selected: down picks the first card', () => expect(gridStep(grid, -1, 1)).toBe(0))
  test('no layout (every box at 0,0): one step', () => {
    const flat = [{ x: 0, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 0 }]
    expect(gridStep(flat, 0, 1)).toBe(1)
    expect(gridStep(flat, 2, 1)).toBe(2)
    expect(gridStep(flat, 1, -1)).toBe(0)
  })
  test('lens buckets: down from a bucket\'s last row lands in the next bucket', () => {
    // bucket A: [0 1 2] [3], bucket B: [4 5]
    const boxes = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 200, y: 0 }, { x: 0, y: 80 }, { x: 0, y: 200 }, { x: 100, y: 200 }]
    expect(gridStep(boxes, 1, 1)).toBe(3)
    expect(gridStep(boxes, 3, 1)).toBe(4)
    expect(gridStep(boxes, 5, -1)).toBe(3)
  })
})

test('ArrowDown in the cards moves by the column count on screen', async () => {
  const user = shell()
  const list = screen.getByRole('listbox')
  list.querySelectorAll<HTMLElement>('[role=option]').forEach((el, i) => {
    el.getBoundingClientRect = () => ({ left: (i % 4) * 200, top: Math.floor(i / 4) * 120, x: 0, y: 0, width: 180, height: 100, right: 0, bottom: 0, toJSON() {} })
  })
  act(() => useLibrary.getState().select({ linkId: visible[1].id }))
  list.focus()
  await user.keyboard('{ArrowDown}')
  expect(useLibrary.getState().selection.linkId).toBe(visible[5].id)
  await user.keyboard('{ArrowUp}')
  expect(useLibrary.getState().selection.linkId).toBe(visible[1].id)
  await user.keyboard('{ArrowRight}')
  expect(useLibrary.getState().selection.linkId).toBe(visible[2].id)
})
