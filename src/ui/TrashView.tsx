import { useState } from 'react'
import { Folder, Link2, RotateCcw, Trash2 } from 'lucide-react'
import { useLibrary } from '../store/library'
import { TRASH_DAYS } from '../model/trash'
import { hostOf } from '../model/url'
import type { Collection, TrashEntry } from '../model/types'
import { EmptyState } from './kit/EmptyState'
import { Confirm } from './kit/Confirm'
import { READ_ONLY } from './TopBar'
import { fromLabel, isGroup, linkCount, nameOf, plural, useTrashActions } from './useTrashActions'

const DAY = 86_400_000
const ageDays = (iso: string, now: number) => Math.max(0, Math.floor((now - Date.parse(iso)) / DAY))
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const fullDate = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })

/** Where Restore will put it: the old group, or what restoreItem falls back to when that group is gone. */
function restoreTarget(c: Collection, e: TrashEntry) {
  const from = fromLabel(c, e.from)
  if (from !== 'Deleted group') return from
  return isGroup(e.item) ? 'Top level' : 'a “Restored” group'
}

type Ask = { kind: 'one'; e: TrashEntry } | { kind: 'all' } | null

export function TrashView() {
  const c = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const act = useTrashActions()
  const [ask, setAsk] = useState<Ask>(null)
  const [now] = useState(Date.now) // ages are per visit; the view remounts on each open
  const n = c.trash.length
  const ro = (title: string) => (readOnly ? READ_ONLY : title)

  return (
    <main className="main trash" aria-labelledby="list-title" tabIndex={-1}>
      <div className="mh">
        <h1 id="list-title">Trash</h1>
        <span className="n">{plural(n, 'item')}</span>
        <button
          className="btn danger-o"
          disabled={readOnly || n === 0}
          title={ro(n ? 'Delete everything in Trash for good' : 'Trash is already empty')}
          onClick={() => setAsk({ kind: 'all' })}
        >
          <Trash2 size={16} strokeWidth={1.5} aria-hidden />
          Empty Trash
        </button>
      </div>
      {n === 0 ? (
        <EmptyState title="Trash is empty" helper={`Deleted links and groups stay here for ${TRASH_DAYS} days, then are removed for good.`} />
      ) : (
        <div className="trash-scroll">
          <table className="trash-t">
            <caption className="sr-only">Deleted items, newest first</caption>
            <thead>
              <tr>
                <th scope="col" className="cap">Item</th>
                <th scope="col" className="cap">From</th>
                <th scope="col" className="cap">Deleted</th>
                <th scope="col" className="cap">Kept</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {c.trash.map((e) => {
                const id = `trash-${e.item.id}`
                const days = Math.max(0, TRASH_DAYS - ageDays(e.deleted, now))
                const to = restoreTarget(c, e)
                const Icon = isGroup(e.item) ? Folder : Link2
                return (
                  <tr key={e.item.id}>
                    <th scope="row" id={id} className="tr-item">
                      <Icon size={16} strokeWidth={1.5} aria-label={isGroup(e.item) ? 'Group' : 'Link'} />
                      <span className="tr-name">
                        <span className="title">{nameOf(e.item)}</span>
                        <small>{isGroup(e.item) ? `Group · ${plural(linkCount(e.item), 'link')}` : hostOf(e.item.url as string)}</small>
                      </span>
                    </th>
                    <td className="tr-from" data-cap="From">{fromLabel(c, e.from)}</td>
                    <td data-cap="Deleted">
                      <time dateTime={e.deleted} title={fullDate(e.deleted)}>{rtf.format(-ageDays(e.deleted, now), 'day')}</time>
                    </td>
                    <td data-cap="Kept" className={days <= 3 ? 'tr-soon' : undefined}>Removed in {plural(days, 'day')}</td>
                    <td className="tr-acts">
                      <button className="btn" disabled={readOnly} aria-describedby={id} title={ro(`Restore to ${to}`)} onClick={() => act.restore(e.item.id)}>
                        <RotateCcw size={14} strokeWidth={1.5} aria-hidden />
                        Restore
                      </button>
                      <button className="btn danger-o" disabled={readOnly} aria-describedby={id} title={ro('Delete for good, skipping the 30 days')} onClick={() => setAsk({ kind: 'one', e })}>
                        Delete forever
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <div className="ft">
        <span>{plural(n, 'item')} · kept {TRASH_DAYS} days</span>
        <span className="ft-hint">Ctrl+Z undoes a restore or delete</span>
      </div>
      {ask?.kind === 'one' && (
        <Confirm
          title="Delete forever"
          message={`Delete “${nameOf(ask.e.item)}” forever? This can't be undone.`}
          confirm="Delete forever"
          confirmTitle="Remove this item for good"
          danger
          onConfirm={() => act.deleteForever(ask.e.item.id)}
          onClose={() => setAsk(null)}
        />
      )}
      {ask?.kind === 'all' && (
        <Confirm
          title="Empty Trash"
          message={`Delete all ${plural(n, 'item')} forever? This can't be undone.`}
          confirm="Empty Trash"
          confirmTitle="Remove every item in Trash for good"
          danger
          onConfirm={act.empty}
          onClose={() => setAsk(null)}
        />
      )}
    </main>
  )
}
