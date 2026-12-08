import { useId, useMemo } from 'react'
import { useLibrary } from '../../store/library'
import { collectLinks } from '../../model/tree'
import { Section, useLockedWhy } from './Section'
import { useDraft } from './useDraft'
import { Tooltip } from '../tooltip/Tooltip'
import { gate } from '../kit/gate'
import { ColorPicker } from '../kit/ColorPicker'
import { useColorSuggestions } from '../useColorSuggestions'

const HEX = /^#[0-9a-f]{6}$/i
export const COLOR_ERROR = 'Use a hex color like #E4002B'

function TagRow({ tag, color, why, whyId }: { tag: string; color: string; why: string; whyId: string }) {
  const locked = !!why
  const edit = useLibrary((s) => s.edit)
  const id = useId()
  const suggestions = useColorSuggestions()
  const write = (v: string) => edit((d) => void (v ? (d.settings.tags[tag] = { ...d.settings.tags[tag], color: v }) : delete d.settings.tags[tag]))
  const f = useDraft(color, (v) => HEX.test(v), write, true)
  return (
    <li className="st-row">
      <ColorPicker label={tag} value={color} onCommit={(v) => v !== color && write(v)} allowNone={!!color} disabled={why} suggestions={suggestions} />
      <label htmlFor={id} className="st-tag">
        {tag}
      </label>
      <input id={id} className="mono st-hex" placeholder="#RRGGBB" disabled={locked} aria-invalid={f.bad} aria-describedby={[f.bad && `${id}-e`, locked && whyId].filter(Boolean).join(' ') || undefined} {...f.props} />
      <Tooltip label={why || `Remove the color from ${tag}`}>
        <button
          type="button"
          className="btn"
          {...gate(locked || !color, () => edit((d) => void delete d.settings.tags[tag]))}
          aria-label={`Reset ${tag}`}
          aria-describedby={locked ? whyId : undefined}
        >
          Reset
        </button>
      </Tooltip>
      {f.bad && (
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
    <Section title="Tags" id={id} why={why} help="groups-and-links">
      {tags.length === 0 ? (
        <p className="st-note">No tags yet. Tags you add to links appear here.</p>
      ) : (
        <ul className="st-list" aria-label="Tag colors">
          {tags.map((t) => (
            <TagRow key={t} tag={t} color={collection.settings.tags[t]?.color ?? ''} why={why} whyId={`${id}-why`} />
          ))}
        </ul>
      )}
    </Section>
  )
}
