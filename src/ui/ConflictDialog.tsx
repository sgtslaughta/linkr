import { useState } from 'react'
import type { Conflict } from '../model/merge'
import { findGroup, findLink } from '../model/tree'
import type { Collection } from '../model/types'
import { getPendingConflicts, resolveConflicts } from '../storage/sync'
import { activeSource } from '../storage/connect'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'

type Side = 'mine' | 'theirs'

function itemName(c: Collection, x: Conflict): string {
  const f = (x.mine ?? x.theirs) as { title?: string; name?: string } | null
  return findLink(c, x.id)?.link.title ?? findGroup(c, x.id)?.name ?? f?.title ?? f?.name ?? x.id
}

function show(v: unknown, x: Conflict): string {
  if (x.kind === 'delete-edit') return v == null ? 'Deleted' : 'Kept, with edits'
  if (v === undefined || v === null || v === '') return '(empty)'
  if (Array.isArray(v)) return v.join(', ')
  return typeof v === 'object' ? JSON.stringify(v) : String(v)
}

/** Same-item edits on both sides: pick a side per item, or all at once. */
export function ConflictDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  return (
    <Dialog open={open} wide title="Resolve sync conflicts" onClose={onClose} fallbackFocus={() => document.querySelector('.sync')}>
      <Picker onClose={onClose} />
    </Dialog>
  )
}

function Picker({ onClose }: { onClose(): void }) {
  useLibrary((s) => s.statusMessage) // re-read the list when the count changes
  const collection = useLibrary((s) => s.collection)
  const conflicts = getPendingConflicts()
  const [picks, setPicks] = useState<Record<string, Side>>({})
  const pick = (x: Conflict): Side => picks[x.key] ?? 'mine'
  const done = async (choices: Record<string, Side>, msg: string) => {
    onClose()
    await resolveConflicts(choices)
    toast.success(msg)
  }
  const all = (side: Side) => Object.fromEntries(conflicts.map((x) => [x.key, side]))
  // 105: say where the other version is, by the source's name
  const source = activeSource()?.name ?? 'the source'
  const sideName = (s: Side) => (s === 'mine' ? 'This device' : source)

  return (
    <div className="stack">
      <p>
        This library changed on this device and in {source} since it last synced. Everything else merged on its own. For
        each item below, choose which version to keep. Nothing changes until you choose a button below.
      </p>
      <ul className="conflicts">
        {conflicts.map((x) => (
          <li key={x.key}>
            <fieldset>
              <legend>
                <span className="c-item">{itemName(collection, x)}</span>
                <span className="c-field">{x.kind === 'delete-edit' ? 'deleted on one side' : x.field}</span>
              </legend>
              {(['mine', 'theirs'] as const).map((side) => (
                <Tooltip label={side === 'mine' ? 'Keep the version on this device' : `Take the version saved in ${source}`} key={side}>
                  <label className={`c-opt${pick(x) === side ? ' on' : ''}`}>
                    <input type="radio" name={x.key} checked={pick(x) === side} onChange={() => setPicks((p) => ({ ...p, [x.key]: side }))} />
                    <span className="c-side">{sideName(side)}</span>
                    <span className="c-val">{show(x[side], x)}</span>
                  </label>
                </Tooltip>
              ))}
            </fieldset>
          </li>
        ))}
      </ul>
      <div className="form-acts">
        <Tooltip label="Apply the choices above and save">
          <button type="button" className="btn pri" onClick={() => void done(Object.fromEntries(conflicts.map((x) => [x.key, pick(x)])), 'Conflicts resolved. Saving.')}>
            Apply choices
          </button>
        </Tooltip>
        <Tooltip label="Keep this device’s version of every item and save now">
          <button type="button" className="btn" onClick={() => void done(all('mine'), 'Kept this device’s versions. Saving.')}>
            Keep all from this device
          </button>
        </Tooltip>
        <Tooltip label={`Take every item as saved in ${source} and save now`}>
          <button type="button" className="btn" onClick={() => void done(all('theirs'), `Took the versions from ${source}. Saving.`)}>
            Take all from {source}
          </button>
        </Tooltip>
      </div>
    </div>
  )
}
