import { createElement, useEffect, useId, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { lucideIcon } from '../icons/LinkIcon'
import { brandPath, loadGlyphBrands, searchGlyphs, type Glyph } from '../icons/glyphs'
import { Dialog } from './kit/Dialog'

const COLS = 8
const AUTO = 'Automatic'
/** Free text used as is (an emoji): not a glyph name, and never a URL (Linkr runs airgapped). */
const custom = (s: string) => !!s.trim() && !/^[\w\s:-]+$/.test(s.trim()) && !/[/:]/.test(s)

/** Bundled glyph in the text colour (brand hexes can vanish on the ground). */
function GlyphMark({ value }: { value: string }) {
  if (value.startsWith('lucide:')) {
    const Cmp = lucideIcon(value.slice(7))
    return Cmp ? createElement(Cmp, { size: 20, strokeWidth: 1.5, 'aria-hidden': true }) : null
  }
  const d = value.startsWith('simple:') ? brandPath(value.slice(7)) : undefined
  return d ? <svg width={20} height={20} viewBox="0 0 24 24" aria-hidden><path d={d} fill="currentColor" /></svg> : null
}

interface FieldProps { label: string; value: string; onChange(v: string): void }

/** Form field: shows the chosen glyph and opens the searchable picker. */
export function IconField({ label, value, onChange }: FieldProps) {
  const [open, setOpen] = useState(false)
  const [, loaded] = useState(0)
  useEffect(() => void loadGlyphBrands().then(() => loaded(1), () => {}), [])
  const id = useId()
  return (
    <div className="field">
      <label id={`${id}-l`} htmlFor={id}>{label}</label>
      <button id={id} type="button" className="gp-field" aria-labelledby={`${id}-l ${id}-v`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span className="gp-prev" aria-hidden>
          {custom(value) ? value : <GlyphMark value={value} />}
        </span>
        <span id={`${id}-v`} className={value ? 'gp-val' : 'gp-val auto'}>{value || AUTO}</span>
        <ChevronDown size={16} strokeWidth={1.5} aria-hidden />
      </button>
      {open && createPortal(<GlyphPicker value={value} onPick={(v) => (onChange(v), setOpen(false))} onClose={() => setOpen(false)} />, document.body)}
    </div>
  )
}

interface Option { value: string; name: string; text?: string; title?: string }

/** Searchable grid of bundled glyphs: type to filter, arrows move, Enter picks, Esc closes. */
export function GlyphPicker({ value, onPick, onClose }: { value: string; onPick(v: string): void; onClose(): void }) {
  const [q, setQ] = useState('')
  const [, loaded] = useState(0)
  // a failed chunk load just leaves the brands out
  useEffect(() => void loadGlyphBrands().then(() => loaded(1), () => {}), [])
  const id = useId()

  const head: Option[] = [{ value: '', name: 'None (automatic)', text: `None · ${AUTO.toLowerCase()}` }]
  const free = custom(q) ? q.trim() : !q && custom(value) ? value : ''
  if (free) head.push({ value: free, name: `Use ${free}`, text: `Use “${free}”` })
  let glyphs: Glyph[] = searchGlyphs(q)
  if (!q && value && !custom(value)) glyphs = [{ value, label: value }, ...glyphs.filter((g) => g.value !== value)]
  const opts: Option[] = [...head, ...glyphs.map((g) => ({ value: g.value, name: g.value, title: g.label === g.value ? g.value : `${g.label} (${g.value})` }))]
  const n = opts.length
  const h = head.length

  const [active, setActive] = useState(() => Math.max(0, opts.findIndex((o) => o.value === value)))
  const [lastQ, setLastQ] = useState(q)
  if (q !== lastQ) {
    setLastQ(q)
    setActive(q ? (free ? h - 1 : h) : 0) // typing makes the top match (or the Use row) active, so Enter picks it
  }
  const at = Math.min(active, n - 1)
  const optId = (i: number) => `${id}-o${i}`
  // braces: some engines/polyfills return a value from scrollIntoView, which React would call as a cleanup
  useEffect(() => {
    document.getElementById(optId(at))?.scrollIntoView?.({ block: 'nearest' })
  })

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const g = at - h // grid index, negative on the head rows
    const down = g < 0 ? Math.min(at + 1, n - 1) : Math.min(at + COLS, n - 1)
    const up = g < 0 ? Math.max(at - 1, 0) : g < COLS ? h - 1 : at - COLS
    const move: Record<string, number> = { ArrowDown: down, ArrowUp: up, ArrowRight: Math.min(at + 1, n - 1), ArrowLeft: Math.max(at - 1, 0), PageDown: Math.min(at + COLS * 4, n - 1), PageUp: Math.max(at - COLS * 4, 0) }
    if (e.ctrlKey && (e.key === 'Home' || e.key === 'End')) setActive(e.key === 'Home' ? 0 : n - 1)
    else if (e.key in move) setActive(move[e.key])
    else if (e.key === 'Enter') onPick(opts[at].value)
    else return
    e.preventDefault()
  }

  const option = (o: Option, i: number) => (
    <div
      key={o.value || 'none'}
      id={optId(i)}
      role="option"
      aria-selected={i === at}
      aria-label={o.value === value ? `${o.name} (current)` : o.name}
      title={o.title ?? o.name}
      className={o.value === value ? 'gp-o cur' : 'gp-o'}
      onClick={() => onPick(o.value)}
      onMouseMove={() => i !== at && setActive(i)}
    >
      {i < h ? o.text : <GlyphMark value={o.value} />}
    </div>
  )

  return (
    <Dialog open title="Choose icon" onClose={onClose} className="gp">
      <input
        className="gp-q"
        role="combobox"
        aria-label="Search icons"
        aria-expanded
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={optId(at)}
        placeholder="Search icons and brands"
        autoComplete="off"
        spellCheck={false}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={onKeyDown}
      />
      <div id={`${id}-list`} role="listbox" aria-label="Icons" className="gp-list">
        {head.map(option)}
        <div className="gp-grid" role="presentation">{glyphs.map((_, k) => option(opts[h + k], h + k))}</div>
        {!glyphs.length && <p className="gp-empty">No bundled icon matches. Type an emoji to use it as is.</p>}
      </div>
      <p className="gp-name" aria-live="polite">{opts[at]?.title ?? opts[at]?.name}{opts[at]?.value === value ? ' · current' : ''}</p>
    </Dialog>
  )
}
