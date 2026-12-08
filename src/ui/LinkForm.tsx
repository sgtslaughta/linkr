import { useContext, useState, type ComponentProps, type ReactNode } from 'react'
import { useLibrary } from '../store/library'
import { addGroup, addLink, findLink, groupPaths, updateLink } from '../model/tree'
import { hostOf } from '../model/url'
import { validateShort, validateTags, validateUrl } from '../model/validate'
import type { Id, Link } from '../model/types'
import { Check, Field, RESTORED, Sheet, undoNote, useDraft } from './Sheet'
import { IconField } from './GlyphPicker'
import { useSiteLookup } from './useSiteLookup'
import { BookmarkletPrompt } from './BookmarkletTip'
import { useShowNudge } from './bookmarkletTips'
import { LinkIcon } from '../icons/LinkIcon'
import { Tooltip } from './tooltip/Tooltip'
import { TriedContext } from './kit/CheckNote'
import { useRevealEdited } from './revealCard'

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
  /** Arrived from the bookmarklet: headed "Save this page", with the site shown and the eye drawn to it. */
  arrival?: boolean
}

export const INBOX = 'Inbox'

/** The page being saved: its icon and domain, so the form is unmistakably about this site. */
function Site({ url, icon }: { url: string; icon: string }) {
  const host = hostOf(url) || url
  return (
    <p className="arrive-site">
      <LinkIcon link={{ id: 'arrival', url, title: host, added: '', updated: '', icon: icon || undefined }} size={20} />
      <span>{host}</span>
    </p>
  )
}

/** The URL field: its verdict waits for the first edit or a submit, so tabbing past an untouched field never turns it red (P3-061). */
function UrlField({ onChange, check, ...rest }: ComponentProps<typeof Field>) {
  const tried = useContext(TriedContext)
  const [edited, setEdited] = useState(false)
  return <Field {...rest} onChange={(v) => (setEdited(true), onChange(v))} check={tried || edited ? check : undefined} />
}

/** Add a link to `groupId`, or edit `linkId`. */
export function LinkForm({ linkId, groupId, initial, groupPicker, notice, onSaved, onClose, stay, arrival }: Props) {
  const collection = useLibrary((s) => s.collection)
  const { edit, select } = useLibrary.getState()
  const link = linkId ? findLink(collection, linkId)?.link : initial
  useRevealEdited(linkId)
  const [gid, setGid] = useState(groupId ?? '')
  // a new link always shows (and can change) where it goes; an edited one stays put (Move to… moves it)
  const picker = groupPicker || !linkId
  const paths = picker ? groupPaths(collection.groups) : null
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
  const url = f.url.trim()
  const nudge = useShowNudge()
  const lookup = useSiteLookup(url, !linkId, f, setF, initial?.url)
  const set = (k: keyof typeof f) => (v: string | boolean) => {
    if (k === 'title' || k === 'desc') lookup.touch(k)
    setF((p) => ({ ...p, [k]: v }))
  }
  const short = f.short.trim()
  const checks = {
    url: validateUrl(url, link?.url),
    short: validateShort(short, collection, linkId ?? null, link?.short),
    tags: validateTags(f.tags, link?.tags?.join(', ') ?? ''),
  }

  const save = () => {
    if (checks.url.error || checks.short.error || checks.tags.error) return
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
    let to = picker ? pick : groupId
    edit((d) => {
      if (linkId) {
        updateLink(d, linkId, data)
        return
      }
      if (picker && !to) to = addGroup(d, null, INBOX)
      if (to) id = addLink(d, to, data)
    })
    if (id) select(picker && to !== groupId ? { groupId: to, linkId: id } : { linkId: id })
    draft.drop()
    onClose() // first: the form is gone before onSaved shows its toast
    if (id && to && !linkId) onSaved?.(id, to)
  }

  const groupField = paths && (
    <div className="field">
      <label htmlFor="lf-group">Group</label>
      <Tooltip label="Where the link is saved">
        <select id="lf-group" value={pick} onChange={(e) => setGid(e.target.value)} aria-description={groupPicker ? 'Remembered for the next page you save' : undefined} data-autofocus={(arrival && f.title.trim()) || undefined}>
          {paths.size === 0 && <option value="">{INBOX} (new group)</option>}
          {[...paths].map(([id, path]) => <option key={id} value={id}>{path}</option>)}
        </select>
      </Tooltip>
    </div>
  )

  return (
    <Sheet
      title={linkId ? 'Edit link' : arrival ? 'Save this page' : groupPicker ? 'Save link' : 'Add link'}
      attention={arrival}
      helper={'Only the URL is required.' + undoNote() + (draft.restored ? RESTORED : '')}
      onClose={() => (draft.drop(), onClose())}
      onDismiss={stay ? null : () => (draft.keep(), onClose())}
      onSubmit={save}
    >
      {arrival && url && <Site url={url} icon={f.icon} />}
      {notice}
      {groupPicker && groupField}
      <UrlField label="URL" value={f.url} onChange={set('url')} placeholder="https://…" mono check={checks.url} hint="http, https, ftp, mailto or file." autoFocus={!arrival} />
      {!linkId && (
        <small className="lookup" role="status" aria-live="polite">
          {lookup.loading ? 'Looking up title…' : lookup.blocked && nudge && !stay ? 'Next time, use Save to Linkr on the page to get its title and description' : ''}
        </small>
      )}
      {!groupPicker && groupField}
      <Field label="Title" value={f.title} onChange={set('title')} placeholder="Rust std docs" hint="Leave empty to use the domain." replaceOnType={lookup.auto('title')} autoFocus={arrival && !f.title.trim()} />
      <Field label="Shortname" value={f.short} onChange={set('short')} mono placeholder="rs" check={checks.short} hint="Unique. Type `lr <shortname>` in the address bar to open it." />
      <Field label="Tags" value={f.tags} onChange={set('tags')} placeholder="dev/rust, docs" check={checks.tags} hint="Comma separated." />
      <Field label="Type" value={f.type} onChange={set('type')} list="link-types" placeholder="repo, docs, video…" />
      <datalist id="link-types">
        {collection.settings.types.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
      </datalist>
      <IconField label="Icon" value={f.icon} onChange={set('icon')} hint="Pick a glyph or brand, or leave it automatic to use the site's favicon. An image URL must be on the link's own site." />
      <Field label="Description" value={f.desc} onChange={set('desc')} multiline placeholder="What the page is for" replaceOnType={lookup.auto('desc')} />
      <Field label="Notes" value={f.notes} onChange={set('notes')} multiline placeholder="Why you saved it, how to use it" hint="Markdown: `**bold**`, `*italic*`, `` `code` ``, `[link](https://…)`." />
      <div className="checks">
        <Check label="Pinned" hint="Show in Pinned" checked={f.pinned} onChange={set('pinned')} />
        <Check label="Archived" hint="Hide from lists, keep in file" checked={f.archived} onChange={set('archived')} />
      </div>
      {/* the end of the fields, above the pinned Save and Cancel: the tip never pushes the actions up the sheet */}
      {!linkId && !stay && <BookmarkletPrompt />}
    </Sheet>
  )
}
