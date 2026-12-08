import { useState, type ReactNode } from 'react'
import { useLibrary } from '../store/library'
import { addGroup, findGroup, updateGroup } from '../model/tree'
import type { Id } from '../model/types'
import { Field, RESTORED, Sheet, undoNote, useDraft } from './Sheet'
import { IconField } from './GlyphPicker'
import { GroupAppearance } from './GroupAppearance'
import { validateColor } from '../model/validate'
import { ColorPicker } from './kit/ColorPicker'
import { useColorSuggestions } from './useColorSuggestions'

/** The label color field with the color picker beside it (its swatch reads as none while the field is empty or invalid). */
function ColorDot({ color, onPick, children }: { color: string; onPick(v: string): void; children: ReactNode }) {
  const suggestions = useColorSuggestions()
  return (
    <div className="gf-color">
      {children}
      <div className="gf-swatch">
        <ColorPicker label="Label color" value={color} onChange={onPick} allowNone suggestions={suggestions} />
      </div>
    </div>
  )
}

/** Add a group (top level, or inside `parentId`), or edit `groupId`. */
export function GroupForm({ groupId, parentId, onClose }: { groupId?: Id; parentId?: Id; onClose(): void }) {
  const { edit, select, collection } = useLibrary.getState()
  const g = groupId ? findGroup(collection, groupId) : undefined
  const parent = parentId ? findGroup(collection, parentId) : undefined
  const draft = useDraft(`group:${groupId ?? ''}${parent ? `>${parent.id}` : ''}`, () => ({ name: g?.name ?? '', icon: g?.icon ?? '', color: g?.color ?? '', desc: g?.desc ?? '' }))
  const [f, setF] = [draft.value, draft.set]
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))
  // Group appearance (R7): a local draft, previewed outside the library; Save writes it with the fields, in one edit
  const [look, setLook] = useState<unknown>(() => structuredClone(g?.theme))

  const color = f.color.trim()
  const checks = { name: f.name.trim() ? {} : { error: 'Name is required' }, color: validateColor(color) }

  const save = () => {
    if (checks.name.error || checks.color.error) return
    const opt = (s: string) => s.trim() || undefined
    const data = { name: f.name.trim(), icon: opt(f.icon), color: opt(color), desc: opt(f.desc) }
    let id = groupId
    edit((d) => {
      id ??= addGroup(d, parent?.id ?? null, data.name)
      updateGroup(d, id, data)
      const grp = groupId ? findGroup(d, groupId) : undefined
      if (grp && JSON.stringify(look) !== JSON.stringify(grp.theme)) {
        if (look === undefined) delete grp.theme
        else grp.theme = look as typeof grp.theme
      }
    })
    select({ groupId: id, linkId: null })
    draft.drop()
    onClose()
  }

  return (
    <Sheet
      title={g ? `Edit group: ${g.name}` : parent ? 'Add subgroup' : 'Add group'}
      helper={(groupId ? 'Rename or restyle this group.' + undoNote() : parent ? `Added inside “${parent.name}”.` : 'New groups are added at the top level.') + (draft.restored ? RESTORED : '')}
      onClose={() => (draft.drop(), onClose())}
      onDismiss={() => (draft.keep(), onClose())}
      onSubmit={save}
    >
      <Field label="Name" value={f.name} onChange={set('name')} placeholder="Reading list" check={checks.name} />
      <IconField label="Icon" value={f.icon} onChange={set('icon')} />
      <ColorDot color={checks.color.error ? '' : color} onPick={set('color')}>
        <Field label="Label color" value={f.color} onChange={set('color')} mono placeholder="#RRGGBB" check={checks.color} hint="Dot beside the group in the sidebar." />
      </ColorDot>
      <Field label="Description" value={f.desc} onChange={set('desc')} multiline placeholder="What this group is for" />
      {groupId && <GroupAppearance groupId={groupId} theme={look} onTheme={setLook} />}
    </Sheet>
  )
}
