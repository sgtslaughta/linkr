import { useMemo, useState } from 'react'
import { Dialog } from './kit/Dialog'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { useLibrary } from '../store/library'
import { findDuplicates, mergeLinkInto, type DupCluster } from '../model/dedup'
import { trashItem } from '../model/trash'
import type { Collection, Group, Id, Link } from '../model/types'

const MERGE_TITLE = 'Copies tags and missing details into the kept link, moves the others to Trash'
const READ_ONLY = 'This file was made by a newer Linkr. Read-only.'
/** Rendering every cluster of a huge library would freeze the page; actions still cover all of them. */
const SHOW_MAX = 100

/** Group id -> "Parent / Child", built once. */
function groupPaths(groups: Group[], prefix = '', out = new Map<Id, string>()) {
  for (const g of groups) {
    const p = prefix ? `${prefix} / ${g.name}` : g.name
    out.set(g.id, p)
    groupPaths(g.groups, p, out)
  }
  return out
}

/** Merge each cluster into its kept link (default first) inside one draft: one undo step. Returns links trashed. */
function mergeClusters(c: Collection, clusters: DupCluster[], keep: Record<string, Id>): number {
  const live = new Map<Id, Link>()
  const shorts = new Set<string>()
  const index = (gs: Group[]) => {
    for (const g of gs) {
      for (const l of g.links) {
        live.set(l.id, l)
        if (l.short) shorts.add(l.short)
      }
      index(g.groups)
    }
  }
  index(c.groups)
  let n = 0
  for (const cl of clusters) {
    const keptId = keep[cl.key] ?? cl.items[0].link.id
    const kept = live.get(keptId)
    if (!kept) continue
    for (const { link } of cl.items) {
      const other = live.get(link.id)
      if (!other || other.id === keptId) continue
      // The other link leaves the live tree, so its shortname becomes free for the kept one.
      if (other.short) shorts.delete(other.short)
      mergeLinkInto(kept, other, (s) => !shorts.has(s))
      if (kept.short) shorts.add(kept.short)
      trashItem(c, other.id)
      n++
    }
  }
  return n
}

export function DuplicatesDialog({ open, onClose }: { open: boolean; onClose(): void }) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const [keep, setKeep] = useState<Record<string, Id>>({})
  const clusters = useMemo(() => (open ? findDuplicates(collection) : []), [open, collection])
  const paths = useMemo(() => (open ? groupPaths(collection.groups) : new Map<Id, string>()), [open, collection])

  const run = (which: DupCluster[]) => {
    let n = 0
    useLibrary.getState().edit((c) => {
      n = mergeClusters(c, which, keep)
    })
    if (n) toast(`Merged ${n.toLocaleString()} ${n === 1 ? 'duplicate' : 'duplicates'}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
  }

  const footer = (
    <button
      type="button"
      className="btn primary"
      disabled={readOnly || !clusters.length}
      title={readOnly ? READ_ONLY : MERGE_TITLE}
      onClick={() => run(clusters)}
    >
      Merge all
    </button>
  )

  return (
    <Dialog open={open} title="Find duplicates" onClose={onClose} footer={footer} wide>
      {clusters.length === 0 ? (
        <EmptyState
          title="No duplicates found"
          helper="Links count as duplicates when their addresses match after removing tracking parameters, www. and trailing slashes."
        />
      ) : (
        <>
          <p role="status">
            {clusters.length.toLocaleString()} {clusters.length === 1 ? 'set' : 'sets'} of duplicates
            {clusters.length > SHOW_MAX && `, showing the first ${SHOW_MAX}. Merge all covers every set.`}
          </p>
          {clusters.slice(0, SHOW_MAX).map((cl) => {
            const kept = keep[cl.key] ?? cl.items[0].link.id
            return (
              <fieldset key={cl.key} className="dup-cluster">
                <legend>{cl.key}</legend>
                {cl.items.map(({ link, groupId }) => (
                  <label key={link.id} className="dup-row" title="Keep this link; the others in this set are merged into it">
                    <input
                      type="radio"
                      name={`keep-${cl.key}`}
                      checked={kept === link.id}
                      onChange={() => setKeep((k) => ({ ...k, [cl.key]: link.id }))}
                      aria-label={`Keep ${link.title || link.url}`}
                    />{' '}
                    <span>{link.title || link.url}</span> <span>{paths.get(groupId)}</span>{' '}
                    <span>{link.added ? new Date(link.added).toLocaleDateString() : ''}</span>
                  </label>
                ))}
                <button type="button" className="btn" disabled={readOnly} title={readOnly ? READ_ONLY : MERGE_TITLE} onClick={() => run([cl])}>
                  Merge into kept link
                </button>
              </fieldset>
            )
          })}
        </>
      )}
    </Dialog>
  )
}
