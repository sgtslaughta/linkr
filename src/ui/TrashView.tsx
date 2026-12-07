import { useEffect, useRef, useState } from 'react'
import { Folder, Link2, RotateCcw, Trash2 } from 'lucide-react'
import { useLibrary } from '../store/library'
import { TRASH_DAYS, isGroup } from '../model/trash'
import { hostOf } from '../model/url'
import type { Collection, TrashEntry } from '../model/types'
import { EmptyState } from './kit/EmptyState'
import { Confirm } from './kit/Confirm'
import { READ_ONLY } from './TopBar'
import { useTrashActions } from './useTrashActions'
import { allItems, fromLabel, linkCount, nameOf, parentName, removedIn } from './trashFormat'
import { undoHint } from '../text/undo'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'
import { plural } from '../text/plural'

const DAY = 86_400_000
const ageDays = (iso: string, now: number) => Math.max(0, Math.floor((now - Date.parse(iso)) / DAY))
const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' })
const fullDate = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'full', timeStyle: 'short' })

/** Where Restore will put it: the old group, or what restoreItem falls back to when that group is gone. */
function restoreTarget(c: Collection, e: TrashEntry) {
  if (fromLabel(c, e.from) !== 'Deleted group') return parentName(c, e.from)
  return isGroup(e.item) ? 'Top level' : 'a “Restored” group'
}

type Ask = { kind: 'one'; e: TrashEntry; i: number } | { kind: 'all' } | null

export function TrashView() {
  const c = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const act = useTrashActions()
  const [ask, setAsk] = useState<Ask>(null)
  const [now] = useState(Date.now) // ages are per visit; the view remounts on each open
  const n = c.trash.length
  const ro = (title: string) => (readOnly ? READ_ONLY : title)

  // After a Restore or Delete forever, keyboard focus lands on the next row's Restore, else the empty state.
  const refocus = useRef<number | null>(null)
  const empty = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const i = refocus.current
    if (i === null) return
    refocus.current = null
    const btns = document.querySelectorAll<HTMLElement>('.tr-acts .tr-restore')
    ;(btns[Math.min(i, btns.length - 1)] ?? empty.current)?.focus()
  }, [c.trash])

  return (
    <main className="main trash" aria-labelledby="list-title" tabIndex={-1}>
      <div className="mh">
        <h1 id="list-title">Trash</h1>
        <span className="n">{plural(n, 'item')}</span>
        {n > 0 && (
          <Tooltip label={ro('Delete everything in Trash for good')}>
            <button
              className="btn danger-o"
              {...gate(readOnly, () => setAsk({ kind: 'all' }))}
            >
              <Trash2 size={16} strokeWidth={1.5} aria-hidden />
              Empty Trash
            </button>
          </Tooltip>
        )}
      </div>
      {n === 0 ? (
        <div ref={empty} className="trash-empty" tabIndex={-1}>
          <EmptyState title="Trash is empty" helper={`Deleted links and groups stay here for ${TRASH_DAYS} days, then are removed for good.`} />
        </div>
      ) : (
        <div className="trash-scroll">
          <table className="trash-t">
            <caption className="sr-only">Deleted items, newest first</caption>
            <thead>
              <tr>
                <th scope="col" className="cap">Item</th>
                <th scope="col" className="cap">From</th>
                <th scope="col" className="cap">Deleted</th>
                <th scope="col" className="cap">Removed</th>
                <th scope="col"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {c.trash.map((e, i) => {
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
                    {/* .tr-lbl: the column names, shown when the narrow card hides the header (P2-030) */}
                    <td className="tr-from" data-cap="From"><span className="tr-lbl">From </span>{fromLabel(c, e.from)}</td>
                    <td data-cap="Deleted">
                      <span className="tr-lbl">deleted </span>
                      <time dateTime={e.deleted} title={fullDate(e.deleted)}>{rtf.format(-ageDays(e.deleted, now), 'day')}</time>
                    </td>
                    <td data-cap="Removed" className={days <= 3 ? 'tr-soon' : undefined}><span className="tr-lbl">removed </span>{removedIn(days)}</td>
                    <td className="tr-acts">
                      <Tooltip label={ro(`Restore to ${to}`)}>
                        <button
                          className="btn tr-restore"
                          aria-disabled={readOnly || undefined} onClick={readOnly ? undefined : () => ((refocus.current = i), act.restore(e.item.id))}
                          aria-describedby={id}
                        >
                          <RotateCcw size={14} strokeWidth={1.5} aria-hidden />
                          Restore
                        </button>
                      </Tooltip>
                      <Tooltip label={ro('Delete for good, skipping the 30 days')}>
                        <button className="btn danger-o" {...gate(readOnly, () => setAsk({ kind: 'one', e, i }))} aria-describedby={id}>
                          Delete forever
                        </button>
                      </Tooltip>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {n > 0 && (
        <div className="ft">
          <span>{plural(n, 'item')} · kept {TRASH_DAYS} days</span>
          <span className="ft-hint">{undoHint()} undoes a restore or delete</span>
        </div>
      )}
      {ask?.kind === 'one' && (
        <Confirm
          title="Delete forever"
          message={`Delete “${nameOf(ask.e.item)}” forever? This can't be undone.`}
          confirm="Delete forever"
          confirmTitle="Remove this item for good"
          danger
          onConfirm={() => ((refocus.current = ask.i), act.deleteForever(ask.e.item.id))}
          onClose={() => setAsk(null)}
        />
      )}
      {ask?.kind === 'all' && (
        <Confirm
          title="Empty Trash"
          message={`Delete all ${allItems(c.trash)} forever? This can't be undone.`}
          confirm="Empty Trash"
          confirmTitle="Remove every item in Trash for good"
          danger
          onConfirm={() => ((refocus.current = 0), act.empty())}
          onClose={() => setAsk(null)}
        />
      )}
    </main>
  )
}
