import { useState } from 'react'
import { useLibrary } from '../store/library'
import { addLink, findLink, updateLink } from '../model/tree'
import { hostOf, isSafeUrl } from '../model/url'
import type { Collection, Group, Id, Link } from '../model/types'
import { Check, Field, Sheet } from './Sheet'

export const UNSAFE_URL = 'Only http, https, ftp, mailto and file links are allowed'

const every = (gs: Group[]): Link[] => gs.flatMap((g) => [...g.links, ...every(g.groups)])
const owner = (c: Collection, short: string, self?: Id) => every(c.groups).find((l) => l.id !== self && l.short === short)

interface Props {
  linkId?: Id
  groupId?: Id
  onClose(): void
}

/** Add a link to `groupId`, or edit `linkId`. */
export function LinkForm({ linkId, groupId, onClose }: Props) {
  const collection = useLibrary((s) => s.collection)
  const { edit, select } = useLibrary.getState()
  const link = linkId ? findLink(collection, linkId)?.link : undefined
  const [f, setF] = useState(() => ({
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
  const [tried, setTried] = useState(false)
  const set = (k: keyof typeof f) => (v: string | boolean) => setF((p) => ({ ...p, [k]: v }))

  const url = f.url.trim()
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
    }
    let id = linkId
    edit((d) => {
      if (linkId) updateLink(d, linkId, data)
      else if (groupId) id = addLink(d, groupId, data)
    })
    if (id) select({ linkId: id })
    onClose()
  }

  return (
    <Sheet
      title={linkId ? 'Edit link' : 'Add link'}
      helper="Only the URL is required. Changes are one undo step (Ctrl+Z)."
      onClose={onClose}
      onSubmit={save}
    >
      <Field label="URL" value={f.url} onChange={set('url')} placeholder="https://…" mono error={tried ? errors.url : ''} hint="http, https, ftp, mailto or file" />
      <Field label="Title" value={f.title} onChange={set('title')} hint="Leave empty to use the domain" />
      <Field label="Short name" value={f.short} onChange={set('short')} mono error={errors.short} hint="Unique; becomes the catalog number" />
      <Field label="Tags" value={f.tags} onChange={set('tags')} placeholder="dev/rust, docs" hint="Comma separated" />
      <Field label="Type" value={f.type} onChange={set('type')} list="link-types" placeholder="repo, docs, video…" />
      <datalist id="link-types">
        {collection.settings.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </datalist>
      <Field label="Icon" value={f.icon} onChange={set('icon')} mono placeholder="lucide:star, simple:github or https://…" />
      <Field label="Description" value={f.desc} onChange={set('desc')} multiline />
      <Field label="Notes" value={f.notes} onChange={set('notes')} multiline />
      <div className="checks">
        <Check label="Pinned" hint="Show in Pinned" checked={f.pinned} onChange={set('pinned')} />
        <Check label="Archived" hint="Hide from lists, keep in file" checked={f.archived} onChange={set('archived')} />
      </div>
    </Sheet>
  )
}
