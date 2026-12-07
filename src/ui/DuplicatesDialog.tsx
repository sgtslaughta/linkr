import { useEffect, useMemo, useRef, useState } from 'react'
import { Dialog } from './kit/Dialog'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { useLibrary } from '../store/library'
import { findDuplicates, mergeLinkInto, type DupCluster } from '../model/dedup'
import { trashItem } from '../model/trash'
import { groupPaths } from '../model/tree'
import type { Collection, Group, Id, Link } from '../model/types'

const MERGE_TITLE = 'Copies tags and missing details into the kept link, moves the others to Trash'
import { READ_ONLY_NEWER as READ_ONLY } from './readOnly'
import { Tooltip } from './tooltip/Tooltip'
/** Rendering every cluster of a huge library would freeze the page; actions still cover all of them. */
const SHOW_MAX = 100

/** Chosen Keep id if it is still in this cluster, else the first non-archived link (or the first). */
const keptId = (cl: DupCluster, keep: Record<string, Id>): Id =>
  cl.items.some((i) => i.link.id === keep[cl.key]) ? keep[cl.key] : (cl.items.find((i) => !i.link.archived) ?? cl.items[0]).link.id

const day = (iso: string) => iso.slice(0, 10)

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
    const kept0 = keptId(cl, keep)
    const kept = live.get(kept0)
    if (!kept) continue
    for (const { link } of cl.items) {
      const other = live.get(link.id)
      if (!other || other.id === kept0) continue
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
  const focusKey = useRef<string | null | undefined>(undefined) // undefined: none, null: status line
  const statusRef = useRef<HTMLParagraphElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const clusters = useMemo(() => (open ? findDuplicates(collection) : []), [open, collection])
  const paths = useMemo(() => (open ? groupPaths(collection.groups) : new Map<Id, string>()), [open, collection])

  // Forget Keep choices when the dialog closes (adjusting state during render, not in an effect).
  if (!open && Object.keys(keep).length) setKeep({})

  // After a per-cluster merge, focus would drop to <body>: move it to the next set, else the status line.
  useEffect(() => {
    const key = focusKey.current
    if (key === undefined) return
    focusKey.current = undefined
    const next = key === null ? null : [...(bodyRef.current?.querySelectorAll<HTMLElement>('[data-merge]') ?? [])].find((b) => b.dataset.merge === key)
    ;(next ?? statusRef.current ?? document.querySelector<HTMLElement>('dialog[open] .modal-h button'))?.focus()
  }, [clusters])

  const run = (which: DupCluster[], next?: string | null) => {
    let n = 0
    useLibrary.getState().edit((c) => {
      n = mergeClusters(c, which, keep)
    })
    if (!n) return
    toast.success(`Merged ${n.toLocaleString()} ${n === 1 ? 'duplicate' : 'duplicates'}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
    focusKey.current = next
  }

  const nextKey = (i: number) => (i + 1 < Math.min(clusters.length, SHOW_MAX) ? clusters[i + 1].key : null)
  const sets = `${clusters.length.toLocaleString()} ${clusters.length === 1 ? 'set' : 'sets'}`

  const footer = (
    <Tooltip label={readOnly ? READ_ONLY : MERGE_TITLE}>
      <button
        type="button"
        className="btn pri"
        aria-disabled={readOnly || !clusters.length || undefined} onClick={readOnly || !clusters.length ? undefined : () => run(clusters)}
        aria-description={`Merges ${sets}`}
      >
        Merge all
      </button>
    </Tooltip>
  )

  return (
    <Dialog open={open} title="Find duplicates" onClose={onClose} footer={footer} wide>
      {clusters.length === 0 ? (
        <EmptyState
          title="No duplicates found"
          helper="Links count as duplicates when their addresses match after removing tracking parameters, www. and trailing slashes."
        />
      ) : (
        <div ref={bodyRef} className="dup-list">
          <p role="status" ref={statusRef} tabIndex={-1}>
            {sets} of duplicates
            {clusters.length > SHOW_MAX && `, showing the first ${SHOW_MAX}. Merge all covers every set.`}
          </p>
          {clusters.slice(0, SHOW_MAX).map((cl, i) => {
            const kept = keptId(cl, keep)
            return (
              <fieldset key={cl.key} className="dup-cluster">
                <legend>{cl.key}</legend>
                <p className="dup-hint">Choose the link to keep</p>
                {cl.items.map(({ link, groupId }) => (
                  <Tooltip label="Keep this link; the others in this set are merged into it">
                    <label key={link.id} className="dup-row">
                      <input
                        type="radio"
                        name={`keep-${cl.key}`}
                        checked={kept === link.id}
                        onChange={() => setKeep((k) => ({ ...k, [cl.key]: link.id }))}
                        aria-label={`Keep ${link.title || link.url}`}
                      />
                      <span>
                        {link.title || link.url}
                        {link.archived && <span className="dup-arch">Archived</span>}
                      </span>
                      <span>{paths.get(groupId)}</span>
                      <span>{link.added ? day(link.added) : ''}</span>
                    </label>
                  </Tooltip>
                ))}
                <Tooltip label={readOnly ? READ_ONLY : MERGE_TITLE}>
                  <button
                    type="button"
                    className="btn"
                    data-merge={cl.key}
                    aria-disabled={readOnly || undefined} onClick={readOnly ? undefined : () => run([cl], nextKey(i))}
                  >
                    Merge into kept link
                  </button>
                </Tooltip>
              </fieldset>
            )
          })}
        </div>
      )}
    </Dialog>
  )
}

