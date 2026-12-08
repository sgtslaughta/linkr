import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useLibrary } from '../../store/library'
import { BUILTIN_TYPES } from '../../model/detect'
import type { TypeDef } from '../../model/types'
import { Section, useLockedWhy } from './Section'
import { Tooltip } from '../tooltip/Tooltip'
import { gate } from '../kit/gate'
import { IconField } from '../GlyphPicker'

const ID = /^[a-z0-9-]+$/
const HEX = /^#[0-9a-f]{6}$/i
const domainsOf = (v: string) => v.split(/[\s,]+/).filter(Boolean)

interface Draft {
  id: string
  name: string
  icon: string
  color: string
  domains: string
}
const blank: Draft = { id: '', name: '', icon: '', color: '', domains: '' }
const toDraft = (t: TypeDef): Draft => ({ id: t.id, name: t.name, icon: t.icon ?? '', color: t.color ?? '', domains: (t.domains ?? []).join(', ') })

/** Field errors for a draft; `taken` are the ids that may not be reused. */
export function typeErrors(d: Draft, taken: string[]): Partial<Record<keyof Draft, string>> {
  const e: Partial<Record<keyof Draft, string>> = {}
  if (!ID.test(d.id)) e.id = 'Use lowercase letters, numbers and hyphens'
  else if (taken.includes(d.id)) e.id = `A type with id "${d.id}" already exists`
  if (!d.name.trim()) e.name = 'Enter a name'
  if (/^[a-z][a-z0-9+.-]*:\/\/|^(https?|data|javascript):|^[./]/i.test(d.icon.trim())) e.icon = 'Use an icon name or emoji'
  if (d.color && !HEX.test(d.color)) e.color = 'Use a hex color like #E4002B'
  return e
}

function TypeForm({ initial, taken, locked, onSave, onCancel, label }: { initial: Draft; taken: string[]; locked: boolean; onSave(t: TypeDef): void; onCancel?(): void; label: string }) {
  const [d, setD] = useState(initial)
  const [shown, setShown] = useState(false)
  const uid = useId()
  const errs = typeErrors(d, taken)
  const err = (k: keyof Draft) => (shown ? errs[k] : undefined)
  const submit = (ev: FormEvent) => {
    ev.preventDefault()
    setShown(true)
    if (Object.keys(errs).length) return
    const t: TypeDef = { id: d.id, name: d.name.trim() }
    if (d.icon.trim()) t.icon = d.icon.trim()
    if (d.color) t.color = d.color
    const domains = domainsOf(d.domains)
    if (domains.length) t.domains = domains
    onSave(t)
    if (!onCancel) {
      setD(blank)
      setShown(false)
    }
  }
  const field = (k: keyof Draft, text: string, opts: { mono?: boolean; disabled?: boolean; hint?: string; required?: boolean; swatch?: boolean; placeholder?: string } = {}) => (
    <div className="field">
      <label htmlFor={`${uid}-${k}`}>
        {text}
        {opts.required && <span className="st-req" aria-hidden> *</span>}
      </label>
      <div className="st-row">
        <input
          id={`${uid}-${k}`}
          className={opts.mono ? 'mono' : undefined}
          value={d[k]}
          placeholder={opts.placeholder}
          required={opts.required}
          disabled={locked || opts.disabled}
          aria-invalid={!!err(k)}
          aria-describedby={[opts.hint && `${uid}-${k}-h`, err(k) && `${uid}-${k}-e`].filter(Boolean).join(' ') || undefined}
          onChange={(e) => setD({ ...d, [k]: e.target.value })}
        />
        {opts.swatch && (
          // no color yet: the native picker can't be empty, so it reads as "none" instead of a solid black choice (P2-028)
          <input type="color" className={HEX.test(d[k]) ? 'st-sw-pick' : 'st-sw-pick st-sw-none'} aria-label="Color picker" value={HEX.test(d[k]) ? d[k].toLowerCase() : '#000000'} disabled={locked} onChange={(e) => setD({ ...d, [k]: e.target.value.toUpperCase() })} />
        )}
      </div>
      {opts.hint && <small id={`${uid}-${k}-h`}>{opts.hint}</small>}
      {err(k) && (
        <small id={`${uid}-${k}-e`} className="st-err" role="alert">
          {err(k)}
        </small>
      )}
    </div>
  )
  return (
    <form className="st-form" onSubmit={submit} aria-label={label}>
      <p className="st-note" aria-hidden>
        Fields marked <span className="st-req">*</span> are required
      </p>
      {field('id', 'ID', { mono: true, disabled: !!onCancel, required: true, placeholder: 'games', hint: "Lowercase letters, numbers and hyphens, such as games; can't be changed later" })}
      {field('name', 'Name', { required: true, placeholder: 'Games' })}
      <IconField label="Icon" value={d.icon} onChange={(icon) => setD({ ...d, icon })} hint="Optional: an icon or emoji for links of this type" />
      {err('icon') && <small className="st-err" role="alert">{err('icon')}</small>}
      {field('color', 'Color', { mono: true, swatch: true, placeholder: '#E4002B', hint: 'Optional: a hex color, such as #E4002B' })}
      {field('domains', 'Domains', { mono: true, placeholder: 'itch.io, store.steampowered.com', hint: 'Sites of this type, separated by commas, such as itch.io, store.steampowered.com' })}
      <div className="st-row">
        <button type="submit" data-tip="none" className="btn pri" disabled={locked}>
          {onCancel ? 'Save type' : 'Add type'}
        </button>
        {onCancel && (
          <button type="button" className="btn" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

/** Settings: built-in link types (read-only) and your own (add, edit, delete). */
export function TypesEditor() {
  const types = useLibrary((s) => s.collection.settings.types)
  const edit = useLibrary((s) => s.edit)
  const why = useLockedWhy()
  const [editing, setEditing] = useState<string | null>(null)
  const [deleting, setDeleting] = useState<string | null>(null)
  const keep = useRef('')
  const refocus = useRef<'row' | 'list' | null>(null) // where focus goes once the delete question is gone
  const id = useId()
  useEffect(() => {
    if (deleting !== null || !refocus.current) return
    const sel = refocus.current === 'row' ? `[data-del-btn="${CSS.escape(keep.current)}"]` : `[id="${CSS.escape(id)}-yt"]`
    document.querySelector<HTMLElement>(sel)?.focus()
    refocus.current = null
  }, [deleting, id])
  const builtin = BUILTIN_TYPES.map((t) => t.id)
  const used = (except?: string) => [...builtin, ...types.map((t) => t.id)].filter((x) => x !== except)
  return (
    <Section title="Types" id={id} why={why} help="groups-and-links">
      <p className="st-note">A type labels links from the same kind of site, like Docs or Video. Links from a type's domains get it automatically.</p>
      <h4 className="st-sub">Built-in</h4>
      <ul className="st-list" aria-label="Built-in types">
        {BUILTIN_TYPES.map((t) => (
          <li key={t.id}>
            <b>{t.name}</b> <span className="mono st-dim">{(t.domains ?? []).slice(0, 3).join(', ')}…</span>
          </li>
        ))}
      </ul>
      <h4 className="st-sub" id={`${id}-yt`} tabIndex={-1}>
        Your types
      </h4>
      {types.length === 0 && <p className="st-note">No types of your own yet.</p>}
      <ul className="st-list" aria-label="Your types">
        {types.map((t) =>
          editing === t.id ? (
            <li key={t.id}>
              <TypeForm
                label={`Edit type ${t.name}`}
                initial={toDraft(t)}
                taken={used(t.id)}
                locked={!!why}
                onCancel={() => setEditing(null)}
                onSave={(n) => {
                  edit((d) => void (d.settings.types = d.settings.types.map((x) => (x.id === t.id ? n : x))))
                  setEditing(null)
                }}
              />
            </li>
          ) : (
            <li key={t.id} className="st-row">
              <span>
                <b>{t.name}</b> <span className="mono st-dim">{t.id} · {(t.domains ?? []).join(', ')}</span>
              </span>
              {deleting === t.id ? (
                <>
                  <span role="alert">Delete {t.name}? Links keep their type id.</span>
                  <button type="button" className="btn danger" onClick={() => (edit((d) => void (d.settings.types = d.settings.types.filter((x) => x.id !== t.id))), (refocus.current = 'list'), setDeleting(null))}>
                    Delete type
                  </button>
                  <button type="button" className="btn" onClick={() => ((refocus.current = 'row'), (keep.current = t.id), setDeleting(null))} autoFocus>
                    Keep
                  </button>
                </>
              ) : (
                <>
                  <Tooltip label={why || `Change the ${t.name} type`}>
                    <button type="button" className="btn" {...gate(!!why, () => setEditing(t.id))} aria-label={`Edit type ${t.name}`} aria-describedby={why ? `${id}-why` : undefined}>
                      Edit
                    </button>
                  </Tooltip>
                  <Tooltip label={why || `Delete the ${t.name} type; links keep their type id`}>
                    <button type="button" className="btn danger" data-del-btn={t.id} {...gate(!!why, () => setDeleting(t.id))} aria-label={`Delete type ${t.name}`} aria-describedby={why ? `${id}-why` : undefined}>
                      Delete
                    </button>
                  </Tooltip>
                </>
              )}
            </li>
          ),
        )}
      </ul>
      <TypeForm label="Add a type" initial={blank} taken={used()} locked={!!why} onSave={(t) => edit((d) => void d.settings.types.push(t))} />
    </Section>
  )
}
