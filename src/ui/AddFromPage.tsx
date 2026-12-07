import { useEffect, useMemo, type ReactNode } from 'react'
import { navigate, type AddDraft } from '../app/route'
import { normalizeUrl } from '../model/dedup'
import { groupPaths } from '../model/tree'
import type { Collection, Group, Id, Link } from '../model/types'
import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'
import { markBookmarkletDone } from './bookmarkletTips'
import { Dialog } from './kit/Dialog'
import { toast } from './kit/toast'
import { LinkForm } from './LinkForm'
import { READ_ONLY_REASON } from './readOnly'
import { Tooltip } from './tooltip/Tooltip'

export const CAPTURE_GROUP = 'linkr:capture-group'
const REJECTED = "This page's address can't be saved. Only http, https, ftp, mailto and file links are allowed."
/** Leave the add route without a history entry: Back must not reopen the form. */
const home = () => navigate('#/', { replace: true })

/** The first live link (trash excluded) with the same normalized address. */
function findSaved(c: Collection, url: string): { link: Link; groupId: Id } | null {
  if (!url) return null
  const key = normalizeUrl(url)
  const walk = (gs: Group[]): { link: Link; groupId: Id } | null => {
    for (const g of gs) {
      const link = g.links.find((l) => normalizeUrl(l.url) === key)
      const hit = link ? { link, groupId: g.id } : walk(g.groups)
      if (hit) return hit
    }
    return null
  }
  return walk(c.groups)
}

function remembered(paths: Map<Id, string>): Id {
  const last = localStorage.getItem(CAPTURE_GROUP)
  return last && paths.has(last) ? last : ([...paths.keys()][0] ?? '')
}

/** A notice in place of the form, with a way back. */
function Notice({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <Dialog
      open
      title="Save link"
      onClose={home}
      footer={
        <>
          {action}
          <Tooltip label="Close and show the library (Esc)">
            <button type="button" className="btn" onClick={home} aria-description="Nothing is saved">
              Back to library
            </button>
          </Tooltip>
        </>
      }
    >
      {children}
    </Dialog>
  )
}

/**
 * The `#/add` route: a page sent by the bookmarklet or share target, prefilled into the link form.
 * Every value is untrusted input, already sanitized by the route; it is shown as text only and
 * nothing is written before Save.
 */
export function AddFromPage({ draft, onStart, onSources }: { draft: AddDraft; onStart?: () => void; onSources?: () => void }) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const status = useLibrary((s) => s.status)
  const message = useLibrary((s) => s.statusMessage)
  const hasSource = useSources((s) => !!s.activeId)
  const sample = useSources((s) => s.sample)
  const loading = sample && hasSource
  const inSample = sample && !hasSource // an editable sandbox that is never saved
  const paths = useMemo(() => groupPaths(collection.groups), [collection.groups])
  const saved = useMemo(() => findSaved(collection, draft.url), [collection, draft.url])

  // Linkr received a bookmarklet save: its how-to has done its job on this device.
  useEffect(() => {
    if (draft.bookmarklet) markBookmarkletDone()
  }, [draft.bookmarklet])

  // The tab says what this is while the form is open (a tab strip full of "Linkr" hides it).
  useEffect(() => {
    const prev = document.title
    document.title = 'Save this page · Linkr'
    return () => void (document.title = prev)
  }, [])

  // The Shell sits behind this sheet: keep keyboard focus out of it while open.
  useEffect(() => {
    const shell = document.querySelector('.shell')
    shell?.setAttribute('inert', '')
    return () => shell?.removeAttribute('inert')
  }, [])

  if (draft.rejected) return <Notice><p role="alert" className="form-err">{REJECTED}</p></Notice>
  // The chosen source failed to open (not a lock): say why instead of loading forever.
  if (loading && (status === 'error' || status === 'offline'))
    return (
      <Notice
        action={
          onSources && (
            <Tooltip label="Check or change where your library lives">
              <button type="button" className="btn pri" onClick={onSources} aria-description="Opens Sources; this page is offered again after">
                Sources…
              </button>
            </Tooltip>
          )
        }
      >
        <p role="alert" className="form-err">
          Your library couldn’t be opened, so this page can’t be saved yet. {message}
        </p>
      </Notice>
    )
  if (loading)
    return (
      <Notice>
        <p className="note" role="status">Loading your library…</p>
      </Notice>
    )
  if (inSample)
    return (
      <Notice
        action={
          onStart && (
            <Tooltip label="Choose where your own library lives, then save this page">
              <button type="button" className="btn pri" onClick={onStart} aria-description="Opens the first-run choices; this page is saved after">
                Get started
              </button>
            </Tooltip>
          )
        }
      >
        <p className="note">This is the demo library, and nothing here is saved. Choose where your own library lives to save this page.</p>
      </Notice>
    )
  if (readOnly)
    return (
      <Notice>
        <p className="note warn">{READ_ONLY_REASON}</p>
      </Notice>
    )

  const show = () => {
    if (!saved) return
    useLibrary.getState().select({ groupId: saved.groupId, linkId: saved.link.id })
    home()
  }
  const notice = saved && (
    <div className="capture-dup" role="note">
      <p>
        Already saved in {paths.get(saved.groupId)} as “{saved.link.title}”. Save again to keep another copy.
      </p>
      <Tooltip label="Close this form and select the saved link">
        <button type="button" className="btn" onClick={show} aria-description="Nothing new is saved">
          Show it
        </button>
      </Tooltip>
    </div>
  )
  const onSaved = (_id: Id, to: Id) => {
    localStorage.setItem(CAPTURE_GROUP, to)
    const name = groupPaths(useLibrary.getState().collection.groups).get(to) ?? ''
    toast.success(`Saved to ${name}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
  }
  return (
    <LinkForm
      groupId={remembered(paths)}
      groupPicker
      initial={{ url: draft.url, title: draft.title, desc: draft.desc, preview: draft.preview, icon: draft.icon }}
      notice={notice}
      onSaved={onSaved}
      onClose={home}
      stay
      arrival={draft.bookmarklet}
    />
  )
}
