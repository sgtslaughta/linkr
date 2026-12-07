import { useMemo, useState } from 'react'
import { Dialog } from './kit/Dialog'
import { Segmented } from './kit/Choice'
import { toast } from './kit/toast'
import { useLibrary } from '../store/library'
import { applyAutoGroup, planAutoGroup, type AutoGroupScope } from '../model/autogroup'
import { findGroup } from '../model/tree'
import type { Id } from '../model/types'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'

type ScopeKey = 'global' | 'group' | 'deep'
const plural = (n: number, w: string) => `${n.toLocaleString()} ${w}${n === 1 ? '' : 's'}`
const BY: { value: 'domain' | 'type'; label: string }[] = [{ value: 'domain', label: 'Domain' }, { value: 'type', label: 'Type' }]
const READ_ONLY = 'Read-only library. Auto-group needs one you can edit.'

export function AutoGroupDialog({ open, onClose, groupId }: { open: boolean; onClose(): void; groupId?: Id }) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const [pick, setPick] = useState<ScopeKey>('deep')
  const [by, setBy] = useState<'domain' | 'type'>('domain')
  const group = open && groupId ? findGroup(collection, groupId) : undefined
  const key: ScopeKey = group ? pick : 'global'
  const scope: AutoGroupScope = useMemo(
    () => (key === 'global' || !group ? { kind: 'global' } : { kind: 'group', groupId: group.id, descendants: key === 'deep' }),
    [key, group],
  )
  const plan = useMemo(() => (open ? planAutoGroup(collection, scope, by) : null), [open, collection, scope, by])
  const moved = plan?.buckets.reduce((n, b) => n + b.linkIds.length, 0) ?? 0
  const none = !plan?.buckets.length
  const noneText = `Nothing to group: no ${by} has 2 or more links.`

  const apply = () => {
    if (!plan || none) return
    useLibrary.getState().edit((d) => applyAutoGroup(d, scope, plan))
    toast.success(`Grouped ${plural(moved, 'link')} into ${plural(plan.buckets.length, 'group')}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
    onClose()
  }

  const scopes: { value: ScopeKey; label: string }[] = [{ value: 'global', label: 'Whole library' }]
  if (group) scopes.push({ value: 'group', label: 'This group' }, { value: 'deep', label: 'This group and its subgroups' })
  const footer = (
    <Tooltip label={readOnly ? READ_ONLY : undefined}>
      <button type="button" className="btn pri" {...gate(readOnly || none, apply)} >
        Apply
      </button>
    </Tooltip>
  )

  return (
    <Dialog open={open} title="Auto-group links" onClose={onClose} footer={footer}>
      <div className="ag">
        <div className="ag-f">
          <span className="ag-l" aria-hidden>Scope</span>
          <Segmented label="Scope" value={key} options={scopes} onChange={setPick} />
        </div>
        <div className="ag-f">
          <span className="ag-l" aria-hidden>Group by</span>
          <Segmented label="Group by" value={by} options={BY} onChange={setBy} />
        </div>
        <div aria-live="polite" className="ag-preview">
          {none ? (
            <p>{noneText}</p>
          ) : (
            <>
              <ul className="ag-list" aria-label="Preview">
                {plan?.buckets.map((b) => (
                  <li key={b.name}>
                    {b.name} · {plural(b.linkIds.length, 'link')} ({b.existingId ? 'existing group' : 'new'})
                  </li>
                ))}
              </ul>
              <p className="ag-stay">{plan?.stay === 1 ? '1 link stays where it is' : `${plural(plan?.stay ?? 0, 'link')} stay where they are`}</p>
            </>
          )}
        </div>
      </div>
    </Dialog>
  )
}
