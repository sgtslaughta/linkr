import { useId, useMemo, useState } from 'react'
import { useLibrary } from '../../store/library'
import { collectLinks } from '../../model/tree'
import { Section, useLockedWhy } from './SettingsPanel'

const HEX = /^#[0-9a-f]{6}$/i
export const COLOR_ERROR = 'Use a hex color like #E4002B'

function TagRow({ tag, color, locked }: { tag: string; color: string; locked: boolean }) {
  const edit = useLibrary((s) => s.edit)
  const [draft, setDraft] = useState<string | null>(null)
  const id = useId()
  const shown = draft ?? color
  const bad = draft !== null && draft !== '' && !HEX.test(draft)
  const set = (v: string) => {
    setDraft(v)
    if (HEX.test(v)) edit((d) => void (d.settings.tags[tag] = { ...d.settings.tags[tag], color: v }))
  }
  return (
    <li className="st-row">
      <i className="swatch" style={{ width: 16, height: 16, background: color || undefined }} aria-hidden />
      <label htmlFor={id} className="st-tag">
        {tag}
      </label>
      <input id={id} className="mono st-hex" value={shown} placeholder="#RRGGBB" disabled={locked} aria-invalid={bad} aria-describedby={bad ? `${id}-e` : undefined} onChange={(e) => set(e.target.value)} onBlur={() => setDraft(null)} />
      <button
        type="button"
        className="btn"
        disabled={locked || !color}
        title={`Remove the color from ${tag}`}
        aria-label={`Reset ${tag}`}
        onClick={() => {
          setDraft(null)
          edit((d) => void delete d.settings.tags[tag])
        }}
      >
        Reset
      </button>
      {bad && (
        <small id={`${id}-e`} className="st-err" role="alert">
          {COLOR_ERROR}
        </small>
      )}
    </li>
  )
}

/** Settings: every tag in use, with its color (`settings.tags[tag].color`). */
export function TagsEditor() {
  const collection = useLibrary((s) => s.collection)
  const why = useLockedWhy()
  const id = useId()
  const tags = useMemo(() => {
    const set = new Set(Object.keys(collection.settings.tags))
    for (const l of collection.groups.flatMap((g) => collectLinks(g, true))) for (const t of l.tags ?? []) set.add(t)
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [collection])
  return (
    <Section title="Tags" id={id} why={why}>
      {tags.length === 0 ? (
        <p className="st-note">No tags yet. Tags you add to links appear here.</p>
      ) : (
        <ul className="st-list" aria-label="Tag colors">
          {tags.map((t) => (
            <TagRow key={t} tag={t} color={collection.settings.tags[t]?.color ?? ''} locked={!!why} />
          ))}
        </ul>
      )}
    </Section>
  )
}
