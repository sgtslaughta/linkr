import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useLibrary } from '../store/library'
import { hostOf } from '../model/url'
import { search } from '../search/engine'
import { isMac, matchesCombo, resolveShortcuts } from '../keys/keymap'
import { LinkIcon } from '../icons/LinkIcon'
import type { Id } from '../model/types'
import { Dialog } from './kit/Dialog'
import { EmptyState, Typed } from './kit/EmptyState'
import { openLink } from './LinkList'
import { plural } from '../text/plural'
import type { Command } from './commands'
import { paletteResults, type Option } from './paletteResults'
import { Tooltip } from './tooltip/Tooltip'
import { SHORT_RE } from '../model/validate'

interface PaletteProps {
  open: boolean
  initialQuery?: string
  commands: Command[]
  onClose(): void
  onGroup(id: Id): void
  /** Nothing matched: search the links for the text instead */
  onSearch?(q: string): void
  /** Nothing matched a would-be shortname: add a link with it; undefined when read-only */
  onAddShort?(short: string): void
}

/** ⌘K / Ctrl+K: one box over links, groups and commands (WAI-ARIA combobox + listbox). */
export function Palette({ open, ...rest }: PaletteProps) {
  return (
    <Dialog open={open} title="Command palette" onClose={rest.onClose} className="palette" hideTitle>
      <PaletteBody key={rest.initialQuery} {...rest} />
    </Dialog>
  )
}

/** The query echoed in an action label, cut to keep the label within 60 characters. */
const echo = (q: string) => (q.length > 24 ? `${q.slice(0, 23)}…` : q)

const optionTitle = (o: Option) =>
  o.kind === 'link' ? o.link.url : o.kind === 'group' ? `Show the ${o.path} group` : o.command.title

/** The query's first plain match in `text`, bolded (operators like tag: are left alone). */
function Hl({ text, q }: { text: string; q: string }) {
  const i = q && !/:/.test(q) ? text.toLowerCase().indexOf(q.toLowerCase()) : -1
  if (i < 0) return <>{text}</>
  return <>{text.slice(0, i)}<mark>{text.slice(i, i + q.length)}</mark>{text.slice(i + q.length)}</>
}

function PaletteBody({ initialQuery = '', commands, onClose, onGroup, onSearch, onAddShort }: Omit<PaletteProps, 'open'>) {
  const collection = useLibrary((s) => s.collection)
  const { iconService, shortcuts } = collection.settings
  const [query, setQuery] = useState(initialQuery)
  const { sections, best } = useMemo(() => paletteResults(collection, query, commands), [collection, query, commands])
  const flat = useMemo(() => sections.flatMap((s) => s.options), [sections])
  // The active option belongs to one result set; a new query re-targets the best match.
  const [sel, setSel] = useState({ flat, i: best })
  const active = sel.flat === flat ? sel.i : best
  const setActive = (i: number) => setSel({ flat, i })
  const listRef = useRef<HTMLDivElement>(null)
  const id = useId()
  const optId = (i: number) => `${id}-o${i}`

  // Build the shared search index just after the palette paints, so the first keystroke is fast.
  useEffect(() => {
    const t = setTimeout(() => search(collection, '', new Date(), 0), 50)
    return () => clearTimeout(t)
  }, [collection])
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${active}"]`)?.scrollIntoView?.({ block: 'nearest' })
  }, [active, flat])

  const run = (i: number) => {
    const o = flat[i]
    if (!o || (o.kind === 'command' && o.command.disabled)) return
    onClose()
    if (o.kind === 'link') openLink(o.link.url)
    else if (o.kind === 'group') onGroup(o.groupId)
    else o.command.run()
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return // IME composition owns these keys
    if (matchesCombo(e, resolveShortcuts(shortcuts ?? {}).palette, isMac())) return e.preventDefault(), onClose()
    const n = flat.length
    let next: number
    if (e.key === 'ArrowDown') next = (active + 1) % n
    else if (e.key === 'ArrowUp') next = (active - 1 + n) % n
    else if (e.key === 'Home' && !e.shiftKey) next = 0
    else if (e.key === 'End' && !e.shiftKey) next = n - 1
    else if (e.key === 'Enter') return e.preventDefault(), run(active)
    else return
    e.preventDefault()
    if (n) setActive(next)
  }

  const q = query.trim()
  const expanded = flat.length > 0
  let i = -1
  return (
    <>
      <Tooltip label="Type to filter; operators like tag: and in: work too">
        <input
          className="pal-input"
          role="combobox"
          aria-expanded={expanded}
          aria-controls={expanded ? `${id}-list` : undefined}
          aria-autocomplete="list"
          aria-activedescendant={expanded ? optId(active) : undefined}
          aria-label="Search links, groups and commands"
          placeholder="Search links, groups and commands"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          autoComplete="off"
          spellCheck={false}
        />
      </Tooltip>
      <div role="status" className="sr-only">
        {q ? (flat.length ? plural(flat.length, 'result') : 'No results') : ''}
      </div>
      {expanded ? (
        <div className="pal-list" role="listbox" id={`${id}-list`} aria-label="Results" ref={listRef}>
          {sections.map((s) => (
            <div role="group" aria-labelledby={`${id}-${s.label}`} key={s.label}>
              <div className="pal-h" id={`${id}-${s.label}`} role="presentation">{s.label}</div>
              {s.options.map((o) => {
                const n = ++i
                const disabled = o.kind === 'command' && o.command.disabled
                return (
                  <div
                    key={`${o.kind}:${o.key}`}
                    id={optId(n)}
                    data-i={n}
                    role="option"
                    className="pal-o"
                    aria-selected={n === active}
                    aria-disabled={disabled || undefined}
                    title={optionTitle(o)}
                    onMouseMove={() => n !== active && setActive(n)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => run(n)}
                  >
                    {o.kind === 'link' ? (
                      <>
                        <span className="pal-fav">
                          <LinkIcon key={o.link.id + o.link.url} link={o.link} size={16} iconService={iconService} />
                        </span>
                        <span className="pal-t"><Hl text={o.link.title} q={q} /></span>
                        <small className="pal-m"><Hl text={hostOf(o.link.url)} q={q} /></small>
                        {/* the shortname as typed: the theme's upper-casing is for lists, here it is what you type */}
                        <span className="pal-no">{o.link.short}</span>
                      </>
                    ) : o.kind === 'group' ? (
                      <span className="pal-t"><Hl text={o.path} q={q} /></span>
                    ) : (
                      <>
                        <span className="pal-t"><Hl text={o.command.label} q={q} /></span>
                        <small className="pal-m pal-d"><Hl text={o.command.title} q={q} /></small>
                        {o.command.shortcut && <kbd>{o.command.shortcut}</kbd>}
                      </>
                    )}
                  </div>
                )
              })}
            </div>
          ))}
        </div>
      ) : (
        <div className="pal-empty">
          <EmptyState
            level={3}
            title={<>Nothing matches <Typed text={q} /></>}
            helper="Search covers titles, descriptions, notes, shortnames, tags and URLs."
            actions={[
              ...(onAddShort && SHORT_RE.test(q) ? [{ label: `Add a link with shortname “${echo(q)}”`, onClick: () => (onClose(), onAddShort(q)) }] : []),
              ...(onSearch ? [{ label: `Search links for “${echo(q)}”`, onClick: () => (onClose(), onSearch(q)) }] : []),
            ]}
          />
        </div>
      )}
      <p className="pal-hint">
        {!q && <span>Type to search links, groups and commands.<span className="pal-keys"> ↵ runs the top match: shortname, then group, then command.</span></span>}
        {expanded && <span className="pal-keys"><kbd>↑</kbd><kbd>↓</kbd> move</span>}
        {expanded && <span className="pal-keys"><kbd>↵</kbd> open</span>}
        <span className="pal-keys"><kbd>Esc</kbd> close</span>
      </p>
    </>
  )
}
