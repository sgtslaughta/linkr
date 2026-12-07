import { useEffect, useState } from 'react'
import { create } from 'zustand'
import { descMissing, lookupAll, needsFill, titleMissing, type Proposal } from '../capture/fillMissing'
import { collectLinks, findLink, updateLink } from '../model/tree'
import type { Id, Link } from '../model/types'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { toast } from './kit/toast'
import { plural } from './trashFormat'

/** Which links the dialog covers: `ids` the selection, or undefined for the whole library. */
export const useFillMissing = create<{ open: boolean; ids?: Id[] }>(() => ({ open: false }))
export const openFillMissing = (ids?: Id[]) => useFillMissing.setState({ open: true, ids })
const close = () => useFillMissing.setState({ open: false, ids: undefined })

const candidates = (ids?: Id[]): Link[] => {
  const c = useLibrary.getState().collection
  const all = ids ? ids.flatMap((id) => findLink(c, id)?.link ?? []) : c.groups.flatMap((g) => collectLinks(g, true))
  return all.filter(needsFill)
}

/** Fill in missing titles & descriptions: looks each page up, shows old → new, applies the ticked rows in one undo step. */
export function FillMissingDialog() {
  const { open, ids } = useFillMissing()
  return open ? <Run ids={ids} /> : null
}

function Run({ ids }: { ids?: Id[] }) {
  const readOnly = useLibrary((s) => s.readOnly)
  const [links] = useState(() => candidates(ids))
  const [checked, setChecked] = useState(0)
  const [state, setState] = useState<'running' | 'done' | 'cancelled'>(links.length ? 'running' : 'done')
  const [found, setFound] = useState<Proposal[]>([])
  const [off, setOff] = useState<Set<string>>(new Set())
  const [ac] = useState(() => new AbortController())

  useEffect(() => {
    if (!links.length) return
    void lookupAll(links, ac.signal, setChecked).then((r) => {
      setFound(r)
      setState(ac.signal.aborted ? 'cancelled' : 'done')
    })
    return () => ac.abort()
  }, [links, ac])

  const picked = found.filter((p) => !off.has(p.id))
  const apply = () => {
    let n = 0
    useLibrary.getState().edit((d) => {
      for (const p of picked) {
        const cur = findLink(d, p.id)?.link
        if (!cur) continue
        // fill only what is still missing: never overwrite an edit made meanwhile
        const patch: Partial<Link> = {}
        if (p.title && titleMissing(cur)) patch.title = p.title
        if (p.desc && descMissing(cur)) patch.desc = p.desc
        if (Object.keys(patch).length) {
          updateLink(d, p.id, patch)
          n++
        }
      }
    })
    if (n) toast.success(`Filled ${plural(n, 'link')}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
    close()
  }
  const toggle = (id: string) => setOff((s) => new Set(s.has(id) ? [...s].filter((x) => x !== id) : [...s, id]))

  const status =
    state === 'running' ? `Checked ${checked} of ${links.length}` : state === 'cancelled' ? `Cancelled after ${checked} of ${links.length}` : links.length ? `Checked ${links.length} of ${links.length}` : 'Every link already has a title and description.'
  const footer = (
    <>
      {state === 'running' && (
        <button type="button" className="btn" onClick={() => ac.abort()} title="Stop looking; keep what was found so far">
          Cancel lookup
        </button>
      )}
      <button type="button" className="btn pri" disabled={readOnly || state === 'running' || !picked.length} onClick={apply} title={readOnly ? 'Read-only library: nothing can be saved' : undefined}>
        Apply{picked.length ? ` ${picked.length}` : ''}
      </button>
    </>
  )
  return (
    <Dialog open title="Fill in missing titles & descriptions" onClose={close} footer={footer} wide>
      <div className="fm">
        <p className="fm-note">Linkr asks each link’s own site for its title and description (no cookies, no referrer, no other service). Sites that block this are skipped.</p>
        <p role="status" aria-live="polite" className="fm-status">{status}</p>
        {found.length > 0 && (
          <ul className="fm-list" aria-label="Proposed changes">
            {found.map((p) => (
              <li key={p.id}>
                <label>
                  <input type="checkbox" checked={!off.has(p.id)} onChange={() => toggle(p.id)} />
                  <span className="fm-url">{p.url}</span>
                  {p.title && <span className="fm-chg">Title: {p.oldTitle || '(empty)'} → {p.title}</span>}
                  {p.desc && <span className="fm-chg">Description: {p.oldDesc || '(empty)'} → {p.desc}</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
        {state !== 'running' && links.length > 0 && !found.length && <p>No titles or descriptions could be found. Sites usually block this; the Save to Linkr bookmarklet works on any page.</p>}
      </div>
    </Dialog>
  )
}
