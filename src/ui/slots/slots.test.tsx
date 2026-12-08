import { act, render } from '@testing-library/react'
import { beforeEach, expect, test } from 'vitest'
import { emptyCollection, type Link, type Settings } from '../../model/types'
import { useLibrary } from '../../store/library'
import { BUILTINS } from '../../theme/builtins'
import { writeThemeCache } from '../../theme/cache'
import type { ThemeSlots } from '../../theme/types'
import { bootTheme } from '../../theme/useTheme'
import { loadGlyphBrands } from '../../icons/glyphs'
import { LinkGlyph } from './LinkGlyph'
import { ShortName, shortLabel } from './ShortName'
import { TagDisplay } from './TagDisplay'

const cn = BUILTINS['catalog-number'].slots
const link = (p: Partial<Link> = {}): Link =>
  ({ id: 'l1', url: 'https://example.com/x', title: 'X', added: '2026-01-01', updated: '2026-01-01', ...p }) as Link
const settings = (): Settings => emptyCollection().settings

function boot(slots: Partial<ThemeSlots>) {
  writeThemeCache({ settings: { slots }, device: null })
  act(() => bootTheme())
}

beforeEach(() => {
  localStorage.clear()
  act(() => useLibrary.getState().load(emptyCollection()))
  boot({})
})

test('shortLabel per shortname slot', () => {
  expect(cn.shortPrefix).toBe('LR-') // the catalog number (P2-005)
  expect(shortLabel(link({ short: 'rs' }), cn)).toBe('LR-RS')
  expect(shortLabel(link({ short: 'rs' }), { ...cn, shortPrefix: 'LR-' })).toBe('LR-RS') // user prefix still applies
  expect(shortLabel(link({ short: 'rs' }), { ...cn, shortPrefix: 'LR-' }, false)).toBe('RS')
  expect(shortLabel(link({ short: 'rs' }), cn, false)).toBe('RS') // the prefix can still be left off
  expect(shortLabel(link({ short: 'rs' }), { ...cn, shortPrefix: '' })).toBe('RS')
  expect(shortLabel(link({ short: 'rs' }), { ...cn, shortname: 'gate-code' })).toBe('RS')
  expect(shortLabel(link({ short: 'rs' }), { ...cn, shortname: 'pill' })).toBe('rs')
  expect(shortLabel(link(), cn)).toBe('')
})

test('ShortName renders the slot class, nothing without a short', () => {
  const { container, rerender } = render(<ShortName link={link({ short: 'rs' })} />)
  expect(container.querySelector('.short.short-catalog-number')).toHaveTextContent(/^LR-RS$/) // P2-005: rows lead with LR- too
  rerender(<ShortName link={link({ short: 'rs' })} size="detail" />)
  expect(container.querySelector('.short')).toHaveTextContent(/^LR-RS$/)
  expect(container.querySelector('.short')).not.toHaveAttribute('title')
  rerender(<ShortName link={link()} />)
  expect(container).toBeEmptyDOMElement()
})

test('the LR- prefix is decoration: hidden from assistive tech, the tooltip and a copy (P2-005, review I3)', () => {
  const { container } = render(<ShortName link={link({ short: 'gh' })} />)
  const short = container.querySelector('.short')!
  const pfx = short.querySelector('.short-pfx')!
  expect(pfx).toHaveTextContent('LR-')
  expect(pfx).toHaveAttribute('aria-hidden', 'true')
  expect(short).toHaveAttribute('title', 'GH')
  // the text a screen reader (or a copy, user-select: none in slots.css) gets: the shortname alone
  expect([...short.childNodes].filter((n) => n !== pfx).map((n) => n.textContent).join('')).toBe('GH')
})

test('TagDisplay: colour-strip and chip', () => {
  const { container, rerender } = render(<TagDisplay tag="dev/rust" settings={settings()} />)
  expect(container.querySelector('.swatch')).toBeInTheDocument()
  expect(container).toHaveTextContent('dev/rust')
  boot({ tags: 'chip' })
  rerender(<TagDisplay tag="dev/rust" settings={settings()} />)
  expect(container.querySelector('.chip')).toHaveTextContent('dev/rust')
  expect(container.querySelector('.swatch')).toBeNull()
})

test('TagDisplay colour: explicit, else by hash of the top segment', () => {
  const s = settings()
  s.tags['dev/rust'] = { color: '#123456' }
  const { container, rerender } = render(<TagDisplay tag="dev/rust" settings={s} />)
  expect(container.querySelector<HTMLElement>('.swatch')!.style.background).toBe('rgb(18, 52, 86)')
  rerender(<TagDisplay tag="dev/go" settings={settings()} />)
  const a = container.querySelector<HTMLElement>('.swatch')!.style.background
  rerender(<TagDisplay tag="dev" settings={settings()} />)
  expect(container.querySelector<HTMLElement>('.swatch')!.style.background).toBe(a)
  expect(a).toMatch(/^var\(--tag-[1-4]\)$/)
})

test('LinkGlyph: pictogram slot', () => {
  boot({ icons: 'pictogram' })
  const { container, rerender } = render(<LinkGlyph link={link({ type: 'docs' })} />)
  const g = container.querySelector('[data-pictogram="docs"]')!
  expect(g).toHaveAttribute('title', 'Type: docs')
  expect(g).toHaveAttribute('aria-label', 'Type: docs')
  rerender(<LinkGlyph link={link()} />)
  expect(container.querySelector('[data-pictogram="link"]')).toBeInTheDocument()
  // detected from the host when link.type is unset
  rerender(<LinkGlyph link={link({ url: 'https://github.com/a/b' })} />)
  expect(container.querySelector('[data-pictogram="repo"]')).toBeInTheDocument()
})

test('LinkGlyph: a picked icon wins over the type pictogram', async () => {
  await loadGlyphBrands()
  boot({ icons: 'pictogram' })
  const { container, rerender } = render(<LinkGlyph link={link({ type: 'docs', icon: 'lucide:rocket' })} />)
  expect(container.querySelector('[data-pictogram] svg.lucide-rocket')).toBeInTheDocument()
  rerender(<LinkGlyph link={link({ type: 'docs', icon: 'simple:github' })} />)
  expect(container.querySelector('[data-pictogram] svg path')).toBeInTheDocument()
  expect(container.querySelector('[data-pictogram] svg.lucide')).toBeNull()
  // an unknown name resolves like any theme does (letter), not the type pictogram
  rerender(<LinkGlyph link={link({ type: 'docs', icon: 'lucide:no-such-glyph' })} />)
  expect(container.querySelector('[data-pictogram] svg.lucide')).toBeNull()
})

test('LinkGlyph: pictogram slot shows the resolved icon, the type pictogram only when nothing resolves', () => {
  boot({ icons: 'pictogram' })
  const img = 'data:image/png;base64,AAAA'
  const { container, rerender } = render(<LinkGlyph link={link({ type: 'tool', icon: img })} />)
  expect(container.querySelector('[data-pictogram] img')).toHaveAttribute('src', img)
  rerender(<LinkGlyph link={link({ type: 'tool', icon: '🦀' })} />)
  expect(container.querySelector('[data-pictogram]')).toHaveTextContent('🦀')
  // no chosen icon, but a host: the site's favicon (letter if it fails), never the wrench
  rerender(<LinkGlyph link={link({ type: 'tool', url: 'https://zzqq-unknown.test/' })} />)
  expect(container.querySelector('[data-pictogram] img')).toHaveAttribute('src', 'https://zzqq-unknown.test/favicon.ico')
  expect(container.querySelector('[data-pictogram] svg.lucide-wrench')).toBeNull()
  // no host, no icon: the pictogram
  rerender(<LinkGlyph link={link({ type: 'tool', url: '' })} />)
  expect(container.querySelector('[data-pictogram] svg.lucide-wrench')).toBeInTheDocument()
})

test('LinkGlyph: prototype-named types fall back to the link pictogram', () => {
  boot({ icons: 'pictogram' })
  const s = useLibrary.getState().collection.settings
  act(() => useLibrary.setState((st) => ({ collection: { ...st.collection, settings: { ...s, types: [{ id: 'x', name: 'X', icon: 'lucide:__proto__' }] } } })))
  for (const type of ['constructor', '__proto__', 'toString', 'x']) {
    const { container, unmount } = render(<LinkGlyph link={link({ type, url: '' })} />)
    expect(container.querySelector(`[data-pictogram="${type}"] svg`)).toBeInTheDocument()
    unmount()
  }
})

test('TagDisplay: prototype-named tags get a hash colour', () => {
  for (const tag of ['constructor', '__proto__', 'toString']) {
    const { container, unmount } = render(<TagDisplay tag={tag} settings={settings()} />)
    expect(container.querySelector<HTMLElement>('.swatch')!.style.background).toMatch(/^var\(--tag-[1-4]\)$/)
    unmount()
  }
})

test('LinkGlyph: favicon slot has no pictogram', () => {
  const { container } = render(<LinkGlyph link={link({ type: 'docs' })} />)
  expect(container.querySelector('[data-pictogram]')).toBeNull()
  expect(container.querySelector('.fav')).toHaveAttribute('title', 'Type: docs')
})
