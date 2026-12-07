import { useMemo, useState } from 'react'
import { Dialog } from './kit/Dialog'
import { Segmented } from './kit/Choice'
import { toast } from './kit/toast'
import { useLibrary } from '../store/library'
import { applyAutoGroup, planAutoGroup, type AutoGroupScope } from '../model/autogroup'
import { findGroup } from '../model/tree'
import type { Id } from '../model/types'
import { HelpLink } from './help/HelpLink'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'
import { plural } from '../text/plural'
import { READ_ONLY } from './readOnly'

type ScopeKey = 'global' | 'group' | 'deep'
const BY: { value: 'domain' | 'type'; label: string }[] = [{ value: 'domain', label: 'Domain' }, { value: 'type', label: 'Type' }]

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
  // the other options, as actions (P2-075)
  const tries = [
    by === 'domain' && { label: 'Group by type', tip: 'Group these links by type instead', run: () => setBy('type') },
    key !== 'global' && { label: 'Whole library', tip: 'Look across the whole library', run: () => setPick('global') },
  ].filter((t) => !!t)
  const created = plan?.buckets.filter((b) => !b.existingId).length ?? 0

  const apply = () => {
    if (!plan || none) return
    useLibrary.getState().edit((d) => applyAutoGroup(d, scope, plan))
    toast.success(`Grouped ${plural(moved, 'link')} into ${plural(plan.buckets.length, 'group')}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
    onClose()
  }

  const scopes: { value: ScopeKey; label: string }[] = [{ value: 'global', label: 'Whole library' }]
  if (group) scopes.push({ value: 'group', label: 'This group' }, { value: 'deep', label: 'This group and its subgroups' })
  const footer = (
    <div className="ag-foot">
      <HelpLink topic="auto-group" />
      <Tooltip label="Keep everything as it is (Esc)">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
      </Tooltip>
      <Tooltip label={readOnly ? READ_ONLY : none ? 'Nothing to group with these options' : 'Move the links into these groups'}>
        <button type="button" className="btn pri" {...gate(readOnly || none, apply)}>
          Apply
        </button>
      </Tooltip>
    </div>
  )

  return (
    <Dialog open={open} title="Auto-group links" onClose={onClose} footer={footer} className="ag-dlg">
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
            <>
              <p className={tries.length ? 'ag-what' : undefined}>{`Nothing to group: no ${by} has 2 or more links.`}</p>
              {tries.length > 0 && (
                <p className="ag-try">
                  {'Try: '}
                  {tries.map((t, i) => (
                    <span key={t.label}>
                      {i > 0 && ' '}
                      <Tooltip label={t.tip}>
                        <button type="button" className="btn" onClick={t.run}>
                          {t.label}
                        </button>
                      </Tooltip>
                    </span>
                  ))}
                </p>
              )}
            </>
          ) : (
            <>
              <p className="ag-what">{`Creates ${plural(created, 'group')} and moves ${plural(moved, 'link')}. One undo reverts it.`}</p>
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
