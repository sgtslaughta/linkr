import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import type { Collection } from '../../model/types'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import type { Layout, ThemeId } from '../../theme/types'
import { Shell } from '../Shell'
import { columnsOf, forgetColumns, gridStep } from './gridStep'
import { notesSnippet } from './cardText'
import { reloadTips, setRemotePreviews } from '../bookmarkletTips'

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
const fsMod = 'node:fs'
const fs = (await import(/* @vite-ignore */ fsMod)) as { readFileSync(p: string, e: 'utf8'): string }
const cwd = (globalThis as unknown as { process: { cwd(): string } }).process.cwd()

beforeEach(() => (localStorage.clear(), reloadTips()))
afterEach(() => window.history.replaceState(null, '', '/'))

describe('the Cards view always renders cards', () => {
  test.each(['catalog-number', 'index-grid', 'construction-grid', 'terminal-yellow'] as const)('%s', (base) => {
    shell(withLayout({}, base))
    const list = screen.getByRole('grid')
    expect(list).toHaveClass('tiles')
    expect(list.querySelectorAll('.tile[role="row"]')).toHaveLength(visible.length)
    expect(document.querySelector('.row, .cols')).toBeNull()
  })

  test("an old cardStyle 'list' still means cards", () => {
    shell(withLayout({ cardStyle: 'list' } as unknown as Partial<Layout>))
    expect(screen.getByRole('grid')).toHaveClass('tiles')
  })
})

describe('density drives what a card shows', () => {
  test('compact: icon, title, domain; tags as dots; no description, type or short name', () => {
    shell(withLayout({ density: 'compact' }))
    const c = card()
    expect(screen.getByRole('grid')).toHaveAttribute('data-density', 'compact')
    expect(c.querySelector('.fav')).not.toBeNull()
    expect(c).toHaveTextContent('Rust std docs')
    expect(c).toHaveTextContent('doc.rust-lang.org')
    expect(c.querySelector('.tile-desc, .tile-sh, .tile-ty, .chip, .tag')).toBeNull()
    expect(within(c).getByRole('img', { name: 'Tags: dev/rust, reference' })).toHaveClass('tile-dots')
  })

  test.each(['compact', 'comfortable'] as const)('%s: one icon slot holds the favicon and the selection checkbox (it shows one at a time)', (density) => {
    shell(withLayout({ density }))
    for (const c of document.querySelectorAll<HTMLElement>('.tiles > .tile[role="row"]')) {
      const slot = c.querySelector('.tile-h > .tile-ic')!
      expect(slot.querySelector(':scope > .fav')).not.toBeNull()
      expect(c.querySelectorAll('.tile-sel')).toHaveLength(1)
      expect(within(slot as HTMLElement).getByRole('checkbox')).toHaveAccessibleName(/^Select /)
    }
    // the swap: the checkbox shows on hover, focus within or once any card is ticked, and hides the favicon then
    const sel = fs.readFileSync(`${cwd}/src/ui/theme/selection.css`, 'utf8')
    expect(sel).toMatch(/\.tile:is\(:hover, :focus-within\) \.tile-ic > :not\(\.tile-sel\),\s*:is\(\.tiles, \.tiles-lens\):has\(\.tile-sel input:checked\) \.tile-ic > :not\(\.tile-sel\) \{ visibility: hidden; \}/)
  })

  test.each(['compact', 'comfortable'] as const)('Preview card style at %s: the media box shows', (density) => {
    shell(withLayout({ density, cardStyle: 'preview' }))
    expect(card().querySelectorAll('.tile-media')).toHaveLength(1)
  })

  test.each(['compact', 'comfortable'] as const)('%s: usable preview shows a cropped image, else the icon placeholder; the icon slot stays', (density) => {
    act(() => setRemotePreviews(false))
    shell((c) => {
      withLayout({ density })(c)
      c.groups[1].links[0].preview = 'https://cdn.example.com/shot.png' // off-origin: not usable
      c.groups[1].links[1].preview = 'data:image/png;base64,AAAA'
    })
    const cls = density === 'compact' ? '.tile-media.tile-band' : '.tile-media'
    for (const c of document.querySelectorAll('.tiles > .tile[role="row"]')) expect(c.querySelector(`:scope > .row-cell > ${cls}`)).not.toBeNull()
    expect(card(GH).querySelector(`${cls} .tile-ph`)).not.toBeNull()
    expect(card(GH).querySelector('img.tile-preview')).toBeNull()
    const img = card(RS).querySelector(`${cls} img.tile-preview`)!
    expect(img).toHaveAttribute('alt', '')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(card(RS).querySelector('.tile-ph')).toBeNull()
    expect(card(RS).querySelector('.tile-h > .tile-ic > .fav')).not.toBeNull()
    expect(card(RS).classList.contains('tile-has-band')).toBe(density === 'compact')
    fireEvent.error(img)
    expect(card(RS).querySelector('img.tile-preview')).toBeNull()
    expect(card(RS).querySelector(`${cls} .tile-ph`)).not.toBeNull()
  })

  test('the icon card style never shows media; turning the Preview image field off hides it', () => {
    shell(withLayout({ cardStyle: 'icon' }))
    expect(document.querySelector('.tile-media')).toBeNull()
  })
  test.each(['compact', 'comfortable'] as const)('%s: without the preview field there is no media', (density) => {
    shell(withLayout({ density, cardFields: ['icon', 'domain', 'tags'] }))
    expect(document.querySelector('.tile-media')).toBeNull()
  })

  test('comfortable (default): + description, type, tag chips or strips, short name', () => {
    shell()
    const c = card()
    expect(screen.getByRole('grid')).toHaveAttribute('data-density', 'comfortable')
    expect(c.querySelector('.tile-desc')).toHaveTextContent('Standard library API reference')
    expect(c.querySelector('.tile-ty')).toHaveTextContent(/docs/i)
    expect(c.querySelector('.tile-sh')).toHaveTextContent('RS')
    expect(c).toHaveTextContent('dev/rust')
    expect(c.querySelector('.tile-dots, .tile-notes, .tile-dates')).toBeNull()
    expect(c.querySelector(':scope > .row-cell > .tile-media')).not.toBeNull() // the 4:1 banner (placeholder without a preview)
  })

  test('comfortable: a pinned link carries a labelled pin mark', () => {
    shell((c) => {
      withLayout({})(c)
      c.groups[1].links[0].pinned = true
    })
    expect(within(card(GH)).getByRole('img', { name: 'Pinned' })).toBeInTheDocument()
    expect(within(card()).queryByRole('img', { name: 'Pinned' })).toBeNull()
  })

  test('spacious: a cross-origin preview shows by default; javascript: and svg never', () => {
    shell((c) => {
      withLayout({ density: 'spacious' })(c)
      const ls = c.groups[1].links
      ls[2].preview = 'https://cdn.example.com/shot.png'
      ls[3].preview = 'javascript:alert(1)'
      ls[4].preview = 'data:image/svg+xml;base64,PHN2Zz4='
    })
    const img = (id: string) => card(id).querySelector('img.tile-preview')
    expect(img('l_00000003')).toHaveAttribute('src', 'https://cdn.example.com/shot.png')
    expect(img('l_00000003')).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(img('l_00000004')).toBeNull()
    expect(img('l_00000005')).toBeNull()
  })

  test('spacious: with remote previews off, only data: or the link\'s own origin show', () => {
    act(() => setRemotePreviews(false))
    shell((c) => {
      withLayout({ density: 'spacious' })(c)
      const ls = c.groups[1].links
      ls[0].preview = 'https://github.com/og/card.png' // GitHub's own origin
      ls[1].preview = 'data:image/png;base64,AAAA'
      ls[2].preview = 'https://cdn.example.com/shot.png' // off-origin: a tracker or CDN off the airgap
      ls[3].preview = 'javascript:alert(1)'
      ls[4].preview = 'data:image/svg+xml;base64,PHN2Zz4=' // SVG can carry script
    })
    const img = (id: string) => card(id).querySelector('img.tile-preview')
    expect(img(GH)).toHaveAttribute('src', 'https://github.com/og/card.png')
    expect(img(GH)).toHaveAttribute('loading', 'lazy')
    expect(img(GH)).toHaveAttribute('alt', '')
    expect(img(RS)).toHaveAttribute('src', 'data:image/png;base64,AAAA')
    for (const id of ['l_00000003', 'l_00000004', 'l_00000005']) expect(img(id)).toBeNull()
    expect(document.querySelectorAll('img[src*="cdn.example.com"], img[src^="javascript"], img[src*="svg+xml"]')).toHaveLength(0)
  })

  test('spacious: every card keeps the media slot; with no usable preview it shows the icon placeholder', () => {
    act(() => setRemotePreviews(false))
    shell((c) => {
      withLayout({ density: 'spacious' })(c)
      c.groups[1].links[0].preview = 'https://cdn.example.com/shot.png' // off-origin: not usable
      c.groups[1].links[1].preview = 'data:image/png;base64,AAAA'
    })
    const cards = [...screen.getByRole('grid').querySelectorAll('.tile')]
    for (const c of cards) expect(c.querySelector(':scope > .row-cell > .tile-media')).not.toBeNull()
    expect(card(GH).querySelector('.tile-media .tile-ph')).not.toBeNull()
    expect(card(GH).querySelector('img.tile-preview')).toBeNull()
    expect(card(RS).querySelector('.tile-media img.tile-preview')).not.toBeNull()
    expect(card(RS).querySelector('.tile-ph')).toBeNull()
    expect(card(GH).querySelector('.tile-h .fav')).not.toBeNull() // the header icon stays
  })

  test('preview style: every card reserves the media slot; with no usable preview it shows the icon placeholder', () => {
    act(() => setRemotePreviews(false))
    shell((c) => {
      withLayout({ cardStyle: 'preview' })(c)
      c.groups[1].links[0].preview = 'https://cdn.example.com/shot.png'
    })
    const cards = [...screen.getByRole('grid').querySelectorAll('.tile')]
    for (const c of cards) expect(c.querySelector(':scope > .row-cell > .tile-media')).not.toBeNull()
    const ph = card(GH).querySelector('.tile-media .tile-ph')!
    expect(ph).not.toBeNull()
    expect(ph.querySelector('.fav')).not.toBeNull()
    expect(ph).toHaveAttribute('aria-hidden', 'true')
    expect(ph.parentElement).toHaveClass('tile-media') // the css overfills .tile-ph (scaled to 130% of the box height)
    expect(ph.querySelector('.fav')!.firstElementChild).toHaveAttribute('width', '100') // drawn at the base size the scale assumes
  })

  test('spacious: a preview that fails to load turns into the placeholder', () => {
    shell((c) => {
      withLayout({ density: 'spacious' })(c)
      c.groups[1].links[0].preview = 'https://github.com/og/card.png'
    })
    fireEvent.error(card(GH).querySelector('img.tile-preview')!)
    expect(card(GH).querySelector('img.tile-preview')).toBeNull()
    expect(card(GH).querySelector('.tile-media .tile-ph')).not.toBeNull()
  })

  test('spacious: notes snippet and dates', () => {
    shell(withLayout({ density: 'spacious' }))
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

describe('P2-001: tag overflow on cards', () => {
  test.each(['index-grid', 'construction-grid'] as const)('%s: the first tag, then "+N" naming the rest', (base) => {
    shell(withLayout({}, base))
    const tags = card().querySelector('.tags')!
    expect(tags.querySelectorAll('.tag, .chip')).toHaveLength(1)
    const more = tags.querySelector('.tile-more')!
    expect(more).toHaveTextContent('+1')
    expect(more).toHaveAttribute('title', 'dev/rust, reference')
    expect(more.querySelector('.sr-only')).toHaveTextContent('1 more tag: reference')
    // the tags keep this layout when the actions show (they overlay the card's foot, T5a): no stand-in total
    expect(more.querySelector('.tile-total')).toBeNull()
  })
  test('fluid themes list the tags themselves', () => {
    shell(withLayout({}, 'catalog-number'))
    expect(card().querySelectorAll('.tags .tag')).toHaveLength(2)
    expect(card().querySelector('.tile-more')).toBeNull()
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

describe('gridStep: Up/Down by the column count on screen', () => {
  // one grid, 3 columns, 7 cards: rows [0 1 2] [3 4 5] [6]
  const one = (i: number, dir: 1 | -1) => gridStep([7], [3], i, dir)
  test('down and up move a whole row', () => {
    expect(one(1, 1)).toBe(4)
    expect(one(4, -1)).toBe(1)
  })
  test('into a short last row: its last card; past the edges: stays', () => {
    expect(one(5, 1)).toBe(6)
    expect(one(6, 1)).toBe(6)
    expect(one(0, -1)).toBe(0)
  })
  test('nothing selected: the first card; no cards: none', () => {
    expect(one(-1, 1)).toBe(0)
    expect(gridStep([], [], -1, 1)).toBe(-1)
  })
  test('one column (no layout, as in jsdom): one step', () => {
    expect(gridStep([3], [1], 0, 1)).toBe(1)
    expect(gridStep([3], [1], 2, 1)).toBe(2)
    expect(gridStep([3], [1], 1, -1)).toBe(0)
  })
  test("lens buckets: down from a bucket's last row lands in the next bucket, same column", () => {
    // bucket A (3 cols): [0 1 2] [3]; bucket B: [4 5]; bucket C empty; D: [6 7 8]
    const s = [4, 2, 0, 3]
    const c = [3, 3, 3, 3]
    expect(gridStep(s, c, 1, 1)).toBe(3) // short row: its last card
    expect(gridStep(s, c, 3, 1)).toBe(4)
    expect(gridStep(s, c, 5, 1)).toBe(7) // skips the empty bucket
    expect(gridStep(s, c, 7, -1)).toBe(5)
    expect(gridStep(s, c, 5, -1)).toBe(3) // into A's last row, column 1: only card 3 there
    expect(gridStep(s, c, 4, -1)).toBe(3)
  })
})

describe('columnsOf: measured once, then cached until the layout changes', () => {
  test('reads the grid columns; a new density re-measures', () => {
    const ul = document.createElement('ul')
    ul.dataset.density = 'compact'
    ul.style.gridTemplateColumns = '10px 10px 10px'
    document.body.append(ul)
    const spy = vi.spyOn(window, 'getComputedStyle')
    expect(columnsOf(ul)).toBe(3)
    expect(columnsOf(ul)).toBe(3)
    expect(spy).toHaveBeenCalledTimes(1)
    ul.dataset.density = 'spacious'
    ul.style.gridTemplateColumns = '10px 10px'
    expect(columnsOf(ul)).toBe(2)
    expect(spy).toHaveBeenCalledTimes(2)
    spy.mockRestore()
    ul.remove()
  })
  test('forgetColumns disconnects the observer and drops the cache', () => {
    const disconnect = vi.fn()
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect = disconnect })
    const ul = document.createElement('ul')
    ul.style.gridTemplateColumns = '10px 10px'
    document.body.append(ul)
    expect(columnsOf(ul)).toBe(2)
    forgetColumns(ul)
    expect(disconnect).toHaveBeenCalledOnce()
    ul.style.gridTemplateColumns = '10px'
    expect(columnsOf(ul)).toBe(1)
    ul.remove()
    vi.unstubAllGlobals()
  })
})

test('ArrowDown in the cards moves by the column count on screen', async () => {
  const user = shell()
  const list = screen.getByRole('grid')
  list.style.gridTemplateColumns = '1px 1px 1px 1px' // jsdom has no layout: 4 columns
  act(() => useLibrary.getState().select({ linkId: visible[1].id }))
  list.focus()
  await user.keyboard('{ArrowDown}')
  expect(useLibrary.getState().selection.linkId).toBe(visible[5].id)
  await user.keyboard('{ArrowUp}')
  expect(useLibrary.getState().selection.linkId).toBe(visible[1].id)
  await user.keyboard('{ArrowRight}')
  expect(useLibrary.getState().selection.linkId).toBe(visible[2].id)
})
