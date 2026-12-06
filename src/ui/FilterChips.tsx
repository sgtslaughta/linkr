import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { X } from 'lucide-react'
import { useLibrary } from '../store/library'
import { addToken, parseQuery, removeToken, type Chip } from '../search/query'
import { allTypes } from '../model/detect'
import { flattenLinks } from '../search/filter'
import { newId } from '../model/ids'
import type { Collection } from '../model/types'
import { MenuButton, type MenuItem } from './kit/Menu'
import { NameDialog, editSmart } from './SmartList'
import { toast } from './kit/toast'
import { readOnlyWhy } from './useExternalDrop'
import { requestWelcome } from './welcomeRequest'
import { useSources } from '../storage/connect'
import { EmptyState } from './kit/EmptyState'

const searchBox = () => document.getElementById('search') as HTMLInputElement | null

/** Every tag in use plus its parents (`dev/rust` also offers `dev`), sorted. */
function tagsOf(c: Collection): string[] {
  const out = new Set<string>()
  for (const { link } of flattenLinks(c))
    for (const t of link.tags ?? []) t.split('/').forEach((_, i, parts) => out.add(parts.slice(0, i + 1).join('/')))
  return [...out].sort((a, b) => a.localeCompare(b))
}

const STATES: [string, string, string][] = [
  ['Pinned', 'is', 'pinned'],
  ['Archived', 'is', 'archived'],
  ['Added in last 7 days', 'added', '>7d'],
  ['Added in last 30 days', 'added', '>30d'],
  ['Added in last year', 'added', '>1y'],
]

/** The chip's own error, if its value doesn't parse. */
const chipError = (c: Chip) => parseQuery(c.raw, new Date()).errors[0]

/** Removable chips for the operators in `query`, an Add filter menu, Save search, and parse errors. */
interface Props {
  query: string
  onQuery(q: string): void
  /** parse errors from the search, once typing pauses */
  errors?: string[]
}

export function FilterChips({ query, onQuery, errors = [] }: Props) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const [focused, setFocused] = useState(false)
  const [saving, setSaving] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const parsed = useMemo(() => parseQuery(query, new Date()), [query])
  const active = query.trim() !== ''
  const sample = useSources((s) => !s.activeId)

  // Shown while searching, or while the search box (or this row) has focus.
  useEffect(() => {
    const on = (e: FocusEvent) => {
      const t = e.target as Node | null
      setFocused(!!t && (t === searchBox() || !!row.current?.contains(t)))
    }
    // Focus left the page or went nowhere (e.g. a click on blank space): hide unless searching.
    const off = (e: FocusEvent) => e.relatedTarget === null && setFocused(false)
    document.addEventListener('focusin', on)
    document.addEventListener('focusout', off)
    return () => {
      document.removeEventListener('focusin', on)
      document.removeEventListener('focusout', off)
    }
  }, [])

  // Backspace right after a finished chip ("tag:dev ⎵") removes the whole chip.
  useEffect(() => {
    const on = (e: globalThis.KeyboardEvent) => {
      const box = searchBox()
      if (e.key !== 'Backspace' || e.target !== box || !box || e.metaKey || e.ctrlKey || e.altKey) return
      const v = box.value
      const last = parsed.chips.at(-1)
      if (!last || parsed.text || !/\s$/.test(v) || box.selectionStart !== v.length || box.selectionEnd !== v.length) return
      e.preventDefault()
      onQuery(removeToken(v, last.raw))
    }
    document.addEventListener('keydown', on)
    return () => document.removeEventListener('keydown', on)
  }, [parsed, onQuery])

  const tags = useMemo(() => tagsOf(collection), [collection])
  const items = useMemo((): MenuItem[] => {
    const item = (label: string, key: string, value: string): MenuItem => ({
      label,
      title: `Adds ${addToken('', key, value)}`,
      onSelect: () => onQuery(addToken(query, key, value)),
    })
    return [
      ...tags.map((t) => item(`Tag ${t}`, 'tag', t)),
      ...allTypes(collection.settings).map((t) => item(`Type ${t.name}`, 'type', t.id)),
      ...STATES.map(([label, key, value]) => item(label, key, value)),
    ]
  }, [tags, collection.settings, query, onQuery])

  if (!active && !focused) return null

  const remove = (c: Chip, i: number) => {
    onQuery(removeToken(query, c.raw))
    // The chip is gone: hand focus to its left neighbour, else back to the box.
    requestAnimationFrame(() => (row.current?.querySelectorAll<HTMLElement>('.chip')[Math.max(i - 1, 0)] ?? searchBox())?.focus())
  }
  // Never silent: say why nothing opened.
  const onSave = () => {
    if (readOnly) return toast(readOnlyWhy(), sample ? { label: 'Get started', run: requestWelcome, title: 'Choose where your own library lives' } : undefined)
    if (!active) return (searchBox()?.focus(), void toast('Type a search first'))
    setSaving(true)
  }
  const onChipKey = (e: KeyboardEvent, c: Chip, i: number) => {
    if (e.key !== 'Backspace' && e.key !== 'Delete') return
    e.preventDefault()
    e.stopPropagation()
    remove(c, i)
  }

  return (
    <div className="filters" ref={row}>
      <div className="chips" role="group" aria-label="Search filters">
        {parsed.chips.map((c, i) => {
          const err = chipError(c)
          return (
            <button
              key={`${c.raw}-${i}`}
              type="button"
              className={`chip${err ? ' bad' : ''}`}
              aria-label={`Remove filter ${c.raw}`}
              aria-description={err}
              title={err ?? `Remove filter ${c.raw} (Backspace)`}
              onClick={() => remove(c, i)}
              onKeyDown={(e) => onChipKey(e, c, i)}
            >
              <span>{c.raw}</span>
              <X size={12} strokeWidth={2} aria-hidden />
            </button>
          )
        })}
        <MenuButton label="Add filter" title="Narrow the search by tag, type, state or date" items={items} />
        <button
          type="button"
          className="btn"
          aria-disabled={!active || readOnly || undefined}
          title={readOnly ? readOnlyWhy() : active ? 'Keep this search in Smart collections' : 'Type a search first, then keep it in Smart collections'}
          aria-description="Adds this search to Smart collections in the nav"
          onClick={onSave}
        >
          Save search
        </button>
      </div>
      <ul className="filter-errs" aria-live="polite">
        {errors.map((e) => (
          <li key={e}>{e} — ignored; showing results without it</li>
        ))}
      </ul>
      {saving && (
        <NameDialog
          title="Save search"
          initial=""
          confirm="Save"
          confirmTitle="Add to Smart collections (Enter)"
          helper={`Keeps “${query.trim()}” in Smart collections. It updates as your links change.`}
          onSave={(name) =>
            editSmart(`Saved “${name}” to Smart collections`, (list) => void list.push({ id: newId('smart'), name, query: query.trim() }))
          }
          onClose={() => setSaving(false)}
        />
      )}
    </div>
  )
}

const OPS = ['tag:', 'type:', 'domain:', 'in:', 'is:', 'added:', 'updated:']

/** Empty search results: what to try next, and where the operators are explained. */
export function NoMatch({ onClear }: { onClear(): void }) {
  return (
    <EmptyState title="No links match" helper={<>Try fewer filters or check the spelling. Operators: {OPS.map((o) => <code key={o}>{o}</code>)}</>}>
      <button className="btn" onClick={onClear} title="Clear the search and show the group again">
        Clear search
      </button>
      <a className="btn" href="#/help/search-operators" title="How tag:, type:, added: and the other operators work">
        Search operators
      </a>
    </EmptyState>
  )
}
