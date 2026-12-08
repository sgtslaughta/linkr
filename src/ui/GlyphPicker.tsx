import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react'
import { Tooltip } from './tooltip/Tooltip'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { Glyph } from '../icons/Glyph'
import { failedSets, glyphSections, loadAllGlyphs, pendingSets, searchGlyphs, type GlyphSection } from '../icons/glyphs'
import { loadSet, useIconSets, whenIdle } from '../icons/sets'
import { Dialog } from './kit/Dialog'
import { CELL, COLS, GAP, HEAD_ROW, PITCH, SEC_GAP, gridLayout, navigate, optionTop, sectionOf, visibleCells } from './glyphGrid'

const AUTO = 'Automatic'
/** Free text used as is (an emoji): not a glyph name, and never a URL (Linkr runs airgapped). */
const custom = (s: string) => !!s.trim() && !/^[\w\s:-]+$/.test(s.trim()) && !/[/:]/.test(s)
/** Rows assumed visible before the list is measured (jsdom has no layout). */
const VIEW = 360

/** Brands, logos and emoji are lazy chunks, loaded on first open: re-render as each lands (a failed one is left out). */
function useGlyphSets(): number {
  useEffect(() => whenIdle(() => void loadAllGlyphs()), [])
  return useIconSets()
}

interface FieldProps { label: string; value: string; onChange(v: string): void; hint?: string }

/** Form field: shows the chosen glyph and opens the searchable picker. */
export function IconField({ label, value, onChange, hint }: FieldProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const brand = /^(simple|mono):(.+)$/.exec(value)
  return (
    <div className="field">
      <label id={`${id}-l`} htmlFor={id}>{label}</label>
      <Tooltip label={`Choose ${label.toLowerCase()}`}>
        <button id={id} type="button" className="gp-field" aria-labelledby={`${id}-l ${id}-v`} aria-haspopup="dialog" aria-describedby={hint ? `${id}-n` : undefined} onClick={() => setOpen(true)}>
          {value && (
            <span className="gp-prev" aria-hidden>
              {custom(value) ? value : <Glyph value={value} />}
            </span>
          )}
          <span id={`${id}-v`} className={value ? 'gp-val' : 'gp-val auto'}>{value || AUTO}</span>
          <ChevronDown size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </Tooltip>
      {brand && (
        <label className="gp-mono">
          <input type="checkbox" checked={brand[1] === 'mono'} onChange={(e) => onChange(`${e.target.checked ? 'mono' : 'simple'}:${brand[2]}`)} />
          Mono: draw the brand in the text color
        </label>
      )}
      {hint && <small id={`${id}-n`}>{hint}</small>}
      {open && createPortal(<GlyphPicker value={value} onPick={(v) => (onChange(v), setOpen(false))} onClose={() => setOpen(false)} />, document.body)}
    </div>
  )
}

interface Option { value: string; name: string; text?: string; title?: string }

/** Searchable, windowed grid of every bundled glyph: type to filter, arrows move, Enter picks, Esc closes. */
export function GlyphPicker({ value, onPick, onClose }: { value: string; onPick(v: string): void; onClose(): void }) {
  const [q, setQ] = useState('')
  const sets = useGlyphSets()
  const id = useId()
  const list = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [view, setView] = useState({ top: 0, height: VIEW })

  const head: Option[] = [{ value: '', name: 'None (automatic)', text: `None · ${AUTO.toLowerCase()}` }]
  const free = custom(q) ? q.trim() : !q && custom(value) ? value : ''
  if (free) head.push({ value: free, name: `Use ${free}`, text: `Use “${free}”` })
  const h = head.length
  // empty search: every glyph by source; a search: one flat ranked list
  const sections = useMemo<GlyphSection[]>(
    () => (q ? [{ id: 'q', label: '', glyphs: searchGlyphs(q) }] : glyphSections()),
    [q, sets], // eslint-disable-line react-hooks/exhaustive-deps -- sets: a lazy set landed
  )
  const shape = JSON.stringify(sections.map((s) => ({ label: s.label, size: s.glyphs.length })))
  const L = useMemo(() => gridLayout(h, JSON.parse(shape)), [h, shape])
  const flat = useMemo(() => sections.flatMap((s) => s.glyphs), [sections])
  const nGlyphs = flat.length
  const opt = (i: number): Option => {
    if (i < h) return head[i]
    const g = flat[i - h]
    return { value: g.value, name: g.value, title: g.label === g.value ? g.value : `${g.label} (${g.value})` }
  }
  const n = L.n

  const [active, setActive] = useState(() => {
    const i = flat.findIndex((g) => g.value === value)
    return i >= 0 ? h + i : free && value === free ? 1 : 0
  })
  const [lastQ, setLastQ] = useState(q)
  if (q !== lastQ) {
    setLastQ(q)
    setActive(q ? (free ? h - 1 : h) : 0) // typing makes the top match (or the Use row) active, so Enter picks it
  }
  const at = Math.min(active, n - 1)
  const cur = opt(at)
  const optId = (i: number) => `${id}-o${i}`

  // keep the active option in view, below its sticky heading
  useLayoutEffect(() => {
    const el = list.current
    if (!el) return
    const { top, covered } = optionTop(L, at)
    const rowH = at < h ? HEAD_ROW : CELL
    if (top - covered < el.scrollTop) el.scrollTop = top - covered
    else if (top + rowH > el.scrollTop + (el.clientHeight || VIEW)) el.scrollTop = top + rowH - (el.clientHeight || VIEW)
    setView({ top: el.scrollTop, height: el.clientHeight || VIEW })
  }, [at, L, h])

  const jump = (si: number) => {
    const s = L.sections[si]
    setActive(s.first)
    if (list.current) list.current.scrollTop = s.top
    input.current?.focus()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    const to = navigate(L, at, e.key, e.ctrlKey || e.metaKey)
    if (to !== undefined) setActive(to)
    else if (e.key === 'Enter' && n) onPick(cur.value)
    else return
    e.preventDefault()
  }

  const option = (i: number, style?: CSSProperties) => {
    const o = opt(i)
    return (
      <div
        key={o.value || 'none'}
        id={optId(i)}
        role="option"
        aria-selected={i === at}
        aria-label={o.value === value ? `${o.name} (current)` : o.name}
        title={o.title ?? o.name}
        className={o.value === value ? 'gp-o cur' : 'gp-o'}
        style={style}
        onClick={() => onPick(o.value)}
        onMouseMove={() => i !== at && setActive(i)}
      >
        {i < h ? o.text : <Glyph value={o.value} />}
      </div>
    )
  }

  const cells = visibleCells(L, view.top, view.height, at)
  const curSec = sectionOf(L, at)
  const labeled = L.sections.filter((s) => s.label).length > 0
  const pending = pendingSets()

  return (
    <Dialog open title="Choose icon" onClose={onClose} className="gp">
      <input
        ref={input}
        className="gp-q"
        role="combobox"
        aria-label="Search icons"
        aria-expanded
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={n ? optId(at) : undefined}
        placeholder="Search icons, brands, logos and emoji"
        autoComplete="off"
        spellCheck={false}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={onKeyDown}
      />
      {labeled && (
        <div className="gp-jump" role="group" aria-label="Jump to">
          {L.sections.map((s, si) => (
            <button
              key={s.label}
              type="button"
              className="gp-jb"
              aria-label={`${s.label}, ${s.size}`}
              aria-current={si === curSec || undefined}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => jump(si)}
            >
              {s.label} <span aria-hidden>{s.size.toLocaleString('en')}</span>
            </button>
          ))}
        </div>
      )}
      {pending.length > 0 && <p className="gp-hint gp-load" role="status">Loading {pending.join(' and ')}…</p>}
      {failedSets().map((s) => (
        <p key={s.id} className="gp-hint gp-err" role="alert">
          Couldn’t load {s.label}.{' '}
          <button type="button" className="gp-retry" onMouseDown={(e) => e.preventDefault()} onClick={() => (void loadSet(s.set!), input.current?.focus())}>
            Try again
          </button>
        </p>
      ))}
      <div
        ref={list}
        id={`${id}-list`}
        role="listbox"
        aria-label="Icons"
        className="gp-list"
        onScroll={(e) => setView({ top: e.currentTarget.scrollTop, height: e.currentTarget.clientHeight || VIEW })}
      >
        {head.map((_, i) => option(i, { height: HEAD_ROW }))}
        {L.sections.map((s, si) => (
          <div
            key={s.label || 'results'}
            role={s.label ? 'group' : 'presentation'}
            aria-labelledby={s.label ? `${id}-h${si}` : undefined}
            className="gp-sec"
            style={{ marginBottom: SEC_GAP }}
          >
            {s.label && <div id={`${id}-h${si}`} role="presentation" className="gp-h" style={{ height: s.heading }}>{s.label}</div>}
            <div className="gp-grid" role="presentation" style={{ height: s.rows ? s.rows * PITCH - GAP : 0 }}>
              {cells.filter((c) => c.section === si).map((c) =>
                option(c.index, {
                  position: 'absolute',
                  top: c.row * PITCH,
                  height: CELL,
                  width: `calc((100% - ${(COLS - 1) * GAP}px) / ${COLS})`,
                  left: `calc(${c.col} * ((100% - ${(COLS - 1) * GAP}px) / ${COLS} + ${GAP}px))`,
                }),
              )}
            </div>
          </div>
        ))}
        {!nGlyphs && <p className="gp-empty">No bundled icon matches. Type an emoji to use it as is.</p>}
      </div>
      <p className="gp-name" aria-live="polite">{n ? `${cur.title ?? cur.name}${cur.value === value ? ' · current' : ''}` : ''}</p>
      <p className="gp-hint">Arrows move · Ctrl+↑↓ next or previous set · Enter picks · Esc closes</p>
    </Dialog>
  )
}
