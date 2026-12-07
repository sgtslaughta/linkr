import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { MoreHorizontal, X } from 'lucide-react'
import { useLibrary } from '../store/library'
import { addToken, parseQuery, removeToken, type Chip } from '../search/query'
import { allTypes } from '../model/detect'
import { flattenLinks, groupExists } from '../search/filter'
import { newId } from '../model/ids'
import type { Collection } from '../model/types'
import { MenuButton, type MenuItem } from './kit/Menu'
import { NameDialog, editSmart } from './SmartList'
import { toast } from './kit/toast'
import { readOnlyWhy } from './useExternalDrop'
import { requestWelcome } from './welcomeRequest'
import { useSources } from '../storage/connect'
import { Tooltip } from './tooltip/Tooltip'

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

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
/** A filter in words ("Tag: dev", "Pinned", "Type: Docs"); the raw syntax stays in its title. */
function chipLabel(c: Chip, coll: Collection): string {
  if (c.key === 'is') return cap(c.value)
  const value = c.key === 'type' ? (allTypes(coll.settings).find((t) => t.id === c.value)?.name ?? c.value) : c.value
  return `${cap(c.key)}: ${value}`
}

/** The chip's own error: its value doesn't parse, or `in:` names no group (P3-050). */
const chipError = (c: Chip, coll: Collection) =>
  parseQuery(c.raw, new Date()).errors[0] ?? (c.key === 'in' && !groupExists(coll, c.value) ? `No group named “${c.value}”` : undefined)

/** Removable chips for the operators in `query`, an Add filter menu, Save search, and parse errors. */
interface Props {
  query: string
  onQuery(q: string): void
  /** parse errors from the search, once typing pauses */
  errors?: string[]
  /** the smart collection last opened from the nav (a new object each time): it becomes the one to update */
  entry?: { id: string } | null
}

export function FilterChips({ query, onQuery, errors = [], entry = null }: Props) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const [focused, setFocused] = useState(false)
  const [saving, setSaving] = useState(false)
  const [renaming, setRenaming] = useState(false)
  const row = useRef<HTMLDivElement>(null)
  const parsed = useMemo(() => parseQuery(query, new Date()), [query])
  const active = query.trim() !== ''
  const sample = useSources((s) => !s.activeId)
  // The smart collection this search started from: it stays the one to update while the query is edited
  const smart = collection.settings.smart
  // Set when opened from the nav (or a search that already is one); editing the query never switches it (M4).
  const [baseId, setBaseId] = useState<string | null>(null)
  const [seen, setSeen] = useState(entry)
  if (entry !== seen) {
    setSeen(entry)
    setBaseId(entry?.id ?? null)
  }
  const exact = active && !baseId ? smart.find((x) => x.query === query.trim()) : undefined
  if (exact) setBaseId(exact.id)
  if (!active && baseId) setBaseId(null)
  const base = smart.find((x) => x.id === baseId)
  const changed = !!base && base.query !== query.trim()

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

  const removeChip = (c: Chip, i: number) => {
    onQuery(removeToken(query, c.raw))
    // The chip is gone: hand focus to its left neighbour, else back to the box.
    requestAnimationFrame(() => (row.current?.querySelectorAll<HTMLElement>('.chip-x')[Math.max(i - 1, 0)] ?? searchBox())?.focus())
  }
  // Never silent: say why nothing opened.
  const onSave = () => {
    if (readOnly) return toast(readOnlyWhy(), sample ? { label: 'Get started', run: requestWelcome, title: 'Choose where your own library lives' } : undefined)
    if (!active) return (searchBox()?.focus(), void toast('Type a search first'))
    setSaving(true)
  }
  const onUpdate = () => {
    if (readOnly) return toast(readOnlyWhy())
    if (!base || !changed) return
    editSmart(`Updated “${base.name}”`, (list) => {
      const x = list.find((x) => x.id === base.id)
      if (x) x.query = query.trim()
    })
  }
  const remove = (id: string, name: string) => editSmart(`Deleted smart collection “${name}”`, (list, d) => void (d.settings.smart = list.filter((x) => x.id !== id)))
  const onChipKey = (e: KeyboardEvent, c: Chip, i: number) => {
    if (e.key !== 'Backspace' && e.key !== 'Delete') return
    e.preventDefault()
    e.stopPropagation()
    removeChip(c, i)
  }

  return (
    <div className="filters" ref={row}>
      <div className="chips" role="group" aria-label="Search filters">
        {parsed.chips.map((c, i) => {
          const err = chipError(c, collection)
          return (
            <span key={`${c.raw}-${i}`} className={`chip${err ? ' bad' : ''}`}>
              <span title={c.raw}>{chipLabel(c, collection)}</span>
              <Tooltip label={err ?? `Remove filter ${c.raw} (Backspace)`}>
                <button
                  type="button"
                  className="chip-x"
                  aria-label={`Remove filter ${c.raw}`}
                  aria-description={err}
                  onClick={() => removeChip(c, i)}
                  onKeyDown={(e) => onChipKey(e, c, i)}
                >
                  <X size={12} strokeWidth={2} aria-hidden />
                </button>
              </Tooltip>
            </span>
          )
        })}
        <MenuButton label="Add filter" title="Narrow the search by tag, type, state or date" items={items} />
        {base ? (
          <>
            <Tooltip label={readOnly ? readOnlyWhy() : changed ? `Save this search as “${base.name}”` : 'Change the search first, then update the collection'}>
              <button type="button" className="btn" aria-disabled={!changed || readOnly || undefined} onClick={onUpdate}>
                Update collection
              </button>
            </Tooltip>
            {!readOnly && (
              <MenuButton
                label="Collection options"
                title={`Rename, delete or save a copy of ${base.name}`}
                icon={<MoreHorizontal size={14} strokeWidth={1.5} aria-hidden />}
                items={[
                  { label: 'Rename…', title: 'Give this smart collection a new name', onSelect: () => setRenaming(true) },
                  { label: 'Save as new…', title: 'Keep this search as another smart collection', onSelect: () => setSaving(true) },
                  { label: 'Delete', title: 'Remove from the nav; links stay. Undo brings it back', onSelect: () => (remove(base.id, base.name), searchBox()?.focus()) },
                ]}
              />
            )}
          </>
        ) : (
          <Tooltip label={readOnly ? readOnlyWhy() : active ? 'Keep this search in Smart collections' : 'Type a search first, then keep it in Smart collections'}>
            <button
              type="button"
              className="btn"
              aria-disabled={!active || readOnly || undefined}
              aria-description="Adds this search to Smart collections in the nav"
              onClick={onSave}
            >
              Save search
            </button>
          </Tooltip>
        )}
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
      {renaming && base && (
        <NameDialog
          title="Rename smart collection"
          initial={base.name}
          confirm="Rename"
          confirmTitle="Save the new name (Enter)"
          onSave={(name) =>
            editSmart(`Renamed “${base.name}” to “${name}”`, (list) => {
              const x = list.find((x) => x.id === base.id)
              if (x) x.name = name
            })
          }
          onClose={() => setRenaming(false)}
        />
      )}
    </div>
  )
}
