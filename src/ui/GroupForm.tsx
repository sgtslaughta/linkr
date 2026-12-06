import { useState } from 'react'
import { useLibrary } from '../store/library'
import { addGroup, findGroup, updateGroup } from '../model/tree'
import type { Id } from '../model/types'
import { Field, RESTORED, Sheet, useDraft } from './Sheet'
import { IconField } from './GlyphPicker'
import { GroupAppearance } from './GroupAppearance'

const HEX = /^#[0-9a-f]{6}$/i

/** Add a group (top level, or inside `parentId`), or edit `groupId`. */
export function GroupForm({ groupId, parentId, onClose }: { groupId?: Id; parentId?: Id; onClose(): void }) {
  const { edit, select, collection } = useLibrary.getState()
  const g = groupId ? findGroup(collection, groupId) : undefined
  const parent = parentId ? findGroup(collection, parentId) : undefined
  const draft = useDraft(`group:${groupId ?? ''}${parent ? `>${parent.id}` : ''}`, () => ({ name: g?.name ?? '', icon: g?.icon ?? '', color: g?.color ?? '', desc: g?.desc ?? '' }))
  const [f, setF] = [draft.value, draft.set]
  const [tried, setTried] = useState(false)
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }))

  const color = f.color.trim()
  const errors = {
    name: f.name.trim() ? '' : 'Name is required',
    color: color && !HEX.test(color) ? 'Use a hex color like #00A3E0' : '',
  }

  const save = () => {
    setTried(true)
    if (errors.name || errors.color) return
    const opt = (s: string) => s.trim() || undefined
    const data = { name: f.name.trim(), icon: opt(f.icon), color: opt(color), desc: opt(f.desc) }
    let id = groupId
    edit((d) => {
      id ??= addGroup(d, parent?.id ?? null, data.name)
      updateGroup(d, id, data)
    })
    select({ groupId: id, linkId: null })
    draft.drop()
    onClose()
  }

  return (
    <Sheet
      title={groupId ? 'Edit group' : parent ? 'Add subgroup' : 'Add group'}
      helper={(groupId ? 'Rename or restyle this group. Ctrl+Z undoes.' : parent ? `Added inside “${parent.name}”.` : 'New groups are added at the top level.') + (draft.restored ? RESTORED : '')}
      onClose={() => (draft.drop(), onClose())}
      onDismiss={() => (draft.keep(), onClose())}
      onSubmit={save}
    >
      <Field label="Name" value={f.name} onChange={set('name')} error={tried ? errors.name : ''} />
      <IconField label="Icon" value={f.icon} onChange={set('icon')} />
      <Field label="Color" value={f.color} onChange={set('color')} mono placeholder="#00A3E0" error={errors.color} hint="Optional hex color" />
      <Field label="Description" value={f.desc} onChange={set('desc')} multiline />
      {groupId && <GroupAppearance groupId={groupId} />}
    </Sheet>
  )
}
