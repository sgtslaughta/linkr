import { useEffect, useState } from 'react'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { create } from 'zustand'
import { descMissing, lookupAll, needsFill, titleMissing, type Proposal } from '../capture/fillMissing'
import { collectLinks, findLink, updateLink } from '../model/tree'
import type { Id, Link } from '../model/types'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { toast } from './kit/toast'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'
import { plural } from '../text/plural'
import { formatCount as fc } from '../text/count'
import { READ_ONLY } from './readOnly'

/** Which links the dialog covers: `ids` the selection, or undefined for the whole library. */
export const useFillMissing = create<{ open: boolean; ids?: Id[]; n: number }>(() => ({ open: false, n: 0 }))
export const openFillMissing = (ids?: Id[]) => useFillMissing.setState((s) => ({ open: true, ids, n: s.n + 1 }))
const close = () => useFillMissing.setState({ open: false, ids: undefined })

const candidates = (ids?: Id[]): Link[] => {
  const c = useLibrary.getState().collection
  const all = ids ? ids.flatMap((id) => findLink(c, id)?.link ?? []) : c.groups.flatMap((g) => collectLinks(g, true))
  return all.filter(needsFill)
}

/** Fill in missing titles & descriptions: looks each page up, shows old → new, applies the ticked rows in one undo step. */
export function FillMissingDialog() {
  const { open, ids, n } = useFillMissing()
  return open ? <Run key={n} ids={ids} /> : null
}

const CH = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
/** Path and query of a URL, cut to 80 characters (the full address is the tooltip). */
const pathOf = (u: string) => {
  const x = new URL(u.trim())
  const s = x.pathname + x.search
  return s.length > 80 ? s.slice(0, 79) + '…' : s
}

/** What a lookup would visit: one row per host, with links that carry a query string split out (a GET with a query may trigger an action). */
interface Target {
  key: string
  host: string
  query: boolean
  links: Link[]
}
const targets = (links: Link[]): Target[] => {
  const m = new Map<string, Target>()
  for (const l of links) {
    let u: URL
    try {
      u = new URL(l.url.trim())
    } catch {
      continue
    }
    if (!/^https?:$/.test(u.protocol)) continue
    const query = u.search !== ''
    const key = `${u.host}${query ? '?' : ''}`
    const t = m.get(key) ?? { key, host: u.host, query, links: [] }
    t.links.push(l)
    m.set(key, t)
  }
  return [...m.values()].sort((a, b) => a.host.localeCompare(b.host) || Number(a.query) - Number(b.query))
}

function Run({ ids }: { ids?: Id[] }) {
  const readOnly = useLibrary((s) => s.readOnly)
  const [links] = useState(() => candidates(ids))
  const [sites] = useState(() => targets(links))
  const [skip, setSkip] = useState<Set<string>>(() => new Set(sites.filter((t) => t.query).map((t) => t.key)))
  const [phase, setPhase] = useState<'choose' | 'running' | 'done' | 'cancelled'>('choose')
  const [todo, setTodo] = useState(0)
  const [checked, setChecked] = useState(0)
  const [found, setFound] = useState<Proposal[]>([])
  const [off, setOff] = useState<Set<string>>(new Set())
  const [shown, setShown] = useState(false) // every site's exact addresses, one toggle for all
  const [ac] = useState(() => new AbortController())
  useEffect(() => () => ac.abort(), [ac])

  const chosen = sites.filter((t) => !skip.has(t.key)).flatMap((t) => t.links)
  // security: nothing is requested until the user confirms which hosts to visit (a shared file may hold hostile URLs)
  const start = () => {
    setTodo(chosen.length)
    setPhase('running')
    void lookupAll(chosen, ac.signal, setChecked).then((r) => {
      setFound(r)
      setPhase(ac.signal.aborted ? 'cancelled' : 'done')
    })
  }
  const flip = (set: Set<string>, id: string) => new Set(set.has(id) ? [...set].filter((x) => x !== id) : [...set, id])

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

  const status = phase === 'running' ? `Checked ${fc(checked)} of ${fc(todo)}` : phase === 'cancelled' ? `Cancelled after ${fc(checked)} of ${fc(todo)}` : `Checked ${fc(todo)} of ${fc(todo)}`
  // closes without filling anything (P2-076); while looking, Cancel lookup stops first
  const cancel = phase !== 'running' && (
    <Tooltip label="Close without filling anything">
      <button type="button" className="btn" onClick={close}>Cancel</button>
    </Tooltip>
  )
  const footer =
    phase === 'choose' ? (
      <>
        {cancel}
        <Tooltip label={readOnly ? READ_ONLY : 'Visit ticked sites to read their titles and descriptions'}>
          <button type="button" className="btn pri" {...gate(readOnly || !chosen.length, start)} >
            Look up {plural(chosen.length, 'link')}
          </button>
        </Tooltip>
      </>
    ) : (
      <>
        {cancel}
        {phase === 'running' && (
          <Tooltip label="Stop looking; keep what was found so far">
            <button type="button" className="btn" onClick={() => ac.abort()}>
              Cancel lookup
            </button>
          </Tooltip>
        )}
        <Tooltip label={readOnly ? READ_ONLY : undefined}>
          <button type="button" className="btn pri" {...gate(readOnly || phase === 'running' || !picked.length, apply)} >
            Apply{picked.length ? ` ${fc(picked.length)}` : ''}
          </button>
        </Tooltip>
      </>
    )
  return (
    <Dialog open title="Fill in missing titles & descriptions" onClose={close} footer={footer} wide>
      <div className="fm">
        {phase === 'choose' &&
          (sites.length ? (
            <>
              <p className="fm-note">
                Looking up a link visits its site once, like opening the page: no cookies, no referrer. Only the ticked sites are contacted, and only after you press the button. A link with a query string may trigger an action on its site, so those start unticked.
              </p>
              <div className="fm-top">
                <label className="check">
                  <input
                    type="checkbox"
                    checked={skip.size === 0}
                    ref={(el) => void (el && (el.indeterminate = skip.size > 0 && skip.size < sites.length))}
                    onChange={() => setSkip(skip.size === 0 ? new Set(sites.map((t) => t.key)) : new Set())}
                  />
                  Select all ({fc(sites.length)})
                </label>
                <Tooltip label="Show or hide the exact addresses that would be visited">
                  <button type="button" className="btn" aria-expanded={shown} onClick={() => setShown((s) => !s)}>
                    {shown ? <ChevronDown {...CH} /> : <ChevronRight {...CH} />}
                    {shown ? 'Hide addresses' : 'Show addresses'}
                  </button>
                </Tooltip>
              </div>
              <ul className="fm-list" aria-label="Sites to visit">
                {sites.map((t) => (
                  <li key={t.key}>
                    <label>
                      <input type="checkbox" checked={!skip.has(t.key)} onChange={() => setSkip((s) => flip(s, t.key))} />
                      <span className="fm-host">{t.host} · {plural(t.links.length, 'link')}</span>
                      {t.query && <span className="fm-chg">With a query string: may trigger an action</span>}
                    </label>
                    {shown && (
                      <ul className="fm-urls" aria-label={`URLs on ${t.host}`}>
                        {t.links.map((l) => (
                          <li key={l.id} title={l.url}>
                            {pathOf(l.url)}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p>Every link already has a title and description, or has no web address to look up.</p>
          ))}
        {phase !== 'choose' && (
          <p role="status" aria-live="polite" className="fm-status">
            {status}
          </p>
        )}
        {found.length > 0 && (
          <ul className="fm-list" aria-label="Proposed changes">
            {found.map((p) => (
              <li key={p.id}>
                <label>
                  <input type="checkbox" checked={!off.has(p.id)} onChange={() => setOff((s) => flip(s, p.id))} />
                  <span className="fm-url">{p.url}</span>
                  {p.title && <span className="fm-chg">Title: {p.oldTitle || '(empty)'} → {p.title}</span>}
                  {p.desc && <span className="fm-chg">Description: {p.oldDesc || '(empty)'} → {p.desc}</span>}
                </label>
              </li>
            ))}
          </ul>
        )}
        {(phase === 'done' || phase === 'cancelled') && !found.length && <p>No titles or descriptions could be found. Sites usually block this; the Save to Linkr bookmarklet works on any page.</p>}
      </div>
    </Dialog>
  )
}
