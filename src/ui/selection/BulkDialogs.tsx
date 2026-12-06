import { useId, useMemo, useState, type FormEvent } from 'react'
import { collectLinks } from '../../model/tree'
import { useLibrary } from '../../store/library'
import { Dialog } from '../kit/Dialog'
import { MoveToMenu } from '../MoveToMenu'
import { plural } from '../trashFormat'
import { bulk, linksOf, parseTags, tagsIn, useBulkDialog } from './bulk'
import { useSelection } from './store'

const close = () => useBulkDialog.setState({ open: null })

/** Add tags: any in the library (suggested as you type) or new ones, comma separated like the link form. */
function AddTag({ ids }: { ids: string[] }) {
  const c = useLibrary((s) => s.collection)
  const all = useMemo(() => tagsIn(c.groups.flatMap((g) => collectLinks(g, true))).map(([t]) => t), [c])
  const [tag, setTag] = useState('')
  const list = useId()
  const add = (e?: FormEvent) => {
    e?.preventDefault()
    if (!parseTags(tag).length) return
    bulk.addTag(ids, tag)
    close()
  }
  return (
    <Dialog
      open
      title={`Add a tag to ${plural(ids.length, 'link')}`}
      onClose={close}
      footer={
        <>
          <button type="button" className="btn" onClick={close} title="Change nothing (Esc)">Cancel</button>
          <button type="submit" form={`${list}-f`} className="btn pri" disabled={!parseTags(tag).length} title={parseTags(tag).length ? `Tag them with ${parseTags(tag).join(', ')} (Enter)` : 'Type a tag first'}>Add tag</button>
        </>
      }
    >
      <form id={`${list}-f`} className="field" onSubmit={add}>
        <label htmlFor={`${list}-i`}>Tag</label>
        <input id={`${list}-i`} list={list} value={tag} onChange={(e) => setTag(e.target.value)} placeholder="work, dev/rust" autoComplete="off" spellCheck={false} autoFocus />
        <datalist id={list}>{all.map((t) => <option key={t} value={t} />)}</datalist>
        <small className="hint">Pick a tag or type new ones, comma separated. A slash nests a tag (dev/rust).</small>
      </form>
    </Dialog>
  )
}

/** Remove a tag: only the tags the selected links carry, with how many carry each. */
function RemoveTag({ ids }: { ids: string[] }) {
  const c = useLibrary((s) => s.collection)
  const tags = useMemo(() => tagsIn(linksOf(c, ids)), [c, ids])
  return (
    <Dialog open title={`Remove a tag from ${plural(ids.length, 'link')}`} onClose={close} footer={<button type="button" className="btn" onClick={close} title="Change nothing (Esc)">Cancel</button>}>
      {tags.length ? (
        <ul className="bulk-tags">
          {tags.map(([t, n]) => (
            <li key={t}>
              <button type="button" className="btn" title={`Remove ${t} from the ${plural(n, 'link')} that carry it`} onClick={() => (bulk.removeTag(ids, t), close())}>
                Remove <b>{t}</b> <small>({n})</small>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">None of the selected links has a tag.</p>
      )}
    </Dialog>
  )
}

/** The dialog the bulk bar opened, over the current selection. */
export function BulkDialogs() {
  const open = useBulkDialog((s) => s.open)
  const sel = useSelection((s) => s.ids)
  const ids = useMemo(() => [...sel], [sel])
  if (!open || !ids.length) return null
  if (open === 'add') return <AddTag ids={ids} />
  if (open === 'remove') return <RemoveTag ids={ids} />
  return <MoveToMenu itemId={ids[0]} itemIds={ids} onClose={close} />
}
