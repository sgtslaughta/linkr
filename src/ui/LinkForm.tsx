import { useState, type ReactNode } from 'react'
import { useLibrary } from '../store/library'
import { addGroup, addLink, findLink, groupPaths, updateLink } from '../model/tree'
import { hostOf, isSafeUrl } from '../model/url'
import type { Collection, Group, Id, Link } from '../model/types'
import { Check, Field, RESTORED, Sheet, useDraft } from './Sheet'
import { IconField } from './GlyphPicker'
import { useSiteLookup } from './useSiteLookup'
import { BookmarkletReminder } from './BookmarkletTip'
import { useShowNudge, useShowReminder } from './bookmarkletTips'

export const UNSAFE_URL = 'Only http, https, ftp, mailto and file links are allowed'

const every = (gs: Group[]): Link[] => gs.flatMap((g) => [...g.links, ...every(g.groups)])
const owner = (c: Collection, short: string, self?: Id) => every(c.groups).find((l) => l.id !== self && l.short === short)

interface Props {
  linkId?: Id
  groupId?: Id
  /** Prefill for a new link (e.g. from the bookmarklet). `preview` is kept as is. */
  initial?: Partial<Link>
  /** Let the user pick the group; with no groups, an "Inbox" group is made on save. */
  groupPicker?: boolean
  /** Shown above the fields (e.g. a duplicate notice). */
  notice?: ReactNode
  /** Called after a new link is saved, before onClose. */
  onSaved?(linkId: Id, groupId: Id): void
  onClose(): void
  /** The sheet is the whole page (bookmarklet add): a press outside it does nothing. */
  stay?: boolean
}

export const INBOX = 'Inbox'

/** Add a link to `groupId`, or edit `linkId`. */
export function LinkForm({ linkId, groupId, initial, groupPicker, notice, onSaved, onClose, stay }: Props) {
  const collection = useLibrary((s) => s.collection)
  const { edit, select } = useLibrary.getState()
  const link = linkId ? findLink(collection, linkId)?.link : initial
  const [gid, setGid] = useState(groupId ?? '')
  const paths = groupPicker ? groupPaths(collection.groups) : null
  // A remembered or chosen group may be gone (undo, another tab): fall back to the first; '' → Inbox on save.
  const pick = paths && !paths.has(gid) ? ([...paths.keys()][0] ?? '') : gid
  const draft = useDraft(linkId ? `link:${linkId}` : `new:${groupId ?? ''}:${initial?.url ?? ''}`, () => ({
    url: link?.url ?? '',
    title: link?.title ?? '',
    short: link?.short ?? '',
    desc: link?.desc ?? '',
    notes: link?.notes ?? '',
    tags: link?.tags?.join(', ') ?? '',
    type: link?.type ?? '',
    icon: link?.icon ?? '',
    pinned: !!link?.pinned,
    archived: !!link?.archived,
  }))
  const [f, setF] = [draft.value, draft.set]
  const [tried, setTried] = useState(false)
  const url = f.url.trim()
  const reminder = useShowReminder()
  const nudge = useShowNudge()
  const lookup = useSiteLookup(url, !linkId, f, setF, initial?.url)
  const set = (k: keyof typeof f) => (v: string | boolean) => {
    if (k === 'title' || k === 'desc') lookup.touch(k)
    setF((p) => ({ ...p, [k]: v }))
  }
  const short = f.short.trim()
  const dup = short ? owner(collection, short, linkId) : undefined
  const errors = {
    url: !url ? 'URL is required' : !isSafeUrl(url) ? UNSAFE_URL : '',
    short: dup ? `Shortname "${short}" is already used by ${dup.title}` : '',
  }

  const save = () => {
    setTried(true)
    if (errors.url || errors.short) return
    const opt = (s: string) => s.trim() || undefined
    const tags = f.tags.split(',').map((t) => t.trim()).filter(Boolean)
    const data = {
      url,
      title: f.title.trim() || hostOf(url) || url,
      short: opt(short),
      desc: opt(f.desc),
      notes: opt(f.notes),
      tags: tags.length ? tags : undefined,
      type: opt(f.type),
      icon: opt(f.icon),
      pinned: f.pinned || undefined,
      archived: f.archived || undefined,
      ...(!linkId && initial?.preview ? { preview: initial.preview } : {}),
    }
    let id = linkId
    let to = groupPicker ? pick : groupId
    edit((d) => {
      if (linkId) {
        updateLink(d, linkId, data)
        return
      }
      if (groupPicker && !to) to = addGroup(d, null, INBOX)
      if (to) id = addLink(d, to, data)
    })
    if (id) select(groupPicker ? { groupId: to, linkId: id } : { linkId: id })
    draft.drop()
    onClose() // first: the form is gone before onSaved shows its toast
    if (id && to && !linkId) onSaved?.(id, to)
  }

  return (
    <Sheet
      title={linkId ? 'Edit link' : groupPicker ? 'Save link' : 'Add link'}
      helper={'Only the URL is required. Changes are one undo step (Ctrl+Z).' + (draft.restored ? RESTORED : '')}
      onClose={() => (draft.drop(), onClose())}
      onDismiss={stay ? null : () => (draft.keep(), onClose())}
      onSubmit={save}
    >
      {notice}
      {!linkId && !stay && reminder && <BookmarkletReminder />}
      {paths && (
        <div className="field">
          <label htmlFor="lf-group">Group</label>
          <select id="lf-group" value={pick} onChange={(e) => setGid(e.target.value)} title="Where the link is saved" aria-description="Remembered for the next page you save">
            {paths.size === 0 && <option value="">{INBOX} (new group)</option>}
            {[...paths].map(([id, path]) => <option key={id} value={id}>{path}</option>)}
          </select>
        </div>
      )}
      <Field label="URL" value={f.url} onChange={set('url')} placeholder="https://…" mono error={tried ? errors.url : ''} hint="http, https, ftp, mailto or file" />
      {!linkId && (
        <small className="lookup" role="status" aria-live="polite">
          {lookup.loading ? 'Looking up title…' : lookup.blocked && nudge && !stay ? 'Next time, use Save to Linkr on the page to get its title and description' : ''}
        </small>
      )}
      <Field label="Title" value={f.title} onChange={set('title')} hint="Leave empty to use the domain" />
      <Field label="Short name" value={f.short} onChange={set('short')} mono error={errors.short} hint="Unique; becomes the catalog number" />
      <Field label="Tags" value={f.tags} onChange={set('tags')} placeholder="dev/rust, docs" hint="Comma separated" />
      <Field label="Type" value={f.type} onChange={set('type')} list="link-types" placeholder="repo, docs, video…" />
      <datalist id="link-types">
        {collection.settings.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </datalist>
      <IconField label="Icon" value={f.icon} onChange={set('icon')} hint="Pick a glyph or brand, or leave automatic for the site's own favicon. Image URLs (YAML) load only from the link's own site." />
      <Field label="Description" value={f.desc} onChange={set('desc')} multiline />
      <Field label="Notes" value={f.notes} onChange={set('notes')} multiline />
      <div className="checks">
        <Check label="Pinned" hint="Show in Pinned" checked={f.pinned} onChange={set('pinned')} />
        <Check label="Archived" hint="Hide from lists, keep in file" checked={f.archived} onChange={set('archived')} />
      </div>
    </Sheet>
  )
}
