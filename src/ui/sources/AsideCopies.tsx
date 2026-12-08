import { useEffect, useState, type FormEvent } from 'react'
import { Lock } from 'lucide-react'
import { downloadText } from '../../export/download'
import { useShortcutHint } from '../../keys/useShortcutHint'
import type { Collection } from '../../model/types'
import { parseCollection } from '../../model/yaml'
import { deleteAside, listAside, readAside, type AsideCopy } from '../../storage/aside'
import { useSources } from '../../storage/connect'
import { NEED_PASSPHRASE } from '../../storage/sources'
import { purgeExpired } from '../../model/trash'
import { BLOCKED, useLibrary, type LibraryState } from '../../store/library'
import { Confirm } from '../kit/Confirm'
import { SecretField } from '../kit/SecretField'
import { toast } from '../kit/toast'
import { Tooltip } from '../tooltip/Tooltip'
import { gate } from '../kit/gate'

type Act = 'restore' | 'download'
type Ask = { key: string; act: Act }
type Pending = { kind: 'restore'; copy: AsideCopy; collection: Collection } | { kind: 'delete'; copy: AsideCopy }

const when = (at: number) => new Date(at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
const kb = (n: number) => (n < 1024 ? `${n} B` : `${Math.round(n / 1024).toLocaleString()} KB`)
const why = (c: AsideCopy) =>
  c.sealed ? 'Couldn’t be read when the source opened; sealed when the source was encrypted' : `Couldn’t be read when the source opened${c.dirty ? '; held unsaved edits' : ''}`
/** Messages only: never the passphrase or a token. */
const said = (e: unknown) => (e instanceof Error && e.message === 'Wrong passphrase' ? 'That passphrase doesn’t open this copy.' : e instanceof Error ? e.message : 'Couldn’t open this copy.')

/** Why Restore can't run now ('' when it can): the edit would be refused, or lost on the next open. */
const restoreBlocked = (s: Pick<LibraryState, 'readOnly' | 'loading' | 'openFailed' | 'status'>) =>
  s.readOnly
    ? 'This library is read-only. Save a copy to edit it.'
    : s.loading || s.openFailed
      ? BLOCKED
      : s.status === 'locked'
        ? 'Unlock this source before restoring'
        : s.status === 'conflict'
          ? 'Resolve the conflict before restoring'
          : ''

/** One undo step; expired Trash goes as on load. True when the library changed. */
function replaceLibrary(copy: Collection): boolean {
  const c = purgeExpired(copy, new Date())
  const { rev, edit } = useLibrary.getState()
  edit((d) => {
    for (const k of Object.keys(d)) if (!(k in c)) delete (d as Record<string, unknown>)[k]
    Object.assign(d, c)
  })
  return useLibrary.getState().rev !== rev
}

/**
 * Sources → "Set-aside copies" of the active source: device copies that could not be read and were kept
 * rather than overwritten. Restore (one undo step, after a confirm), Download as plain YAML, Delete.
 */
export function AsideCopies() {
  const { sources, activeId } = useSources()
  const src = sources.find((s) => s.id === activeId)
  const blockedWhy = useLibrary(restoreBlocked)
  const undoKey = useShortcutHint('undo')
  const [list, setList] = useState<{ id: string; copies: AsideCopy[] } | null>(null)
  const [gen, setGen] = useState(0)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [pass, setPass] = useState('')
  const [error, setError] = useState<{ key: string; msg: string } | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
  useEffect(() => {
    if (!activeId) return
    let live = true
    void listAside(activeId).then((copies) => live && setList({ id: activeId, copies }))
    return () => {
      live = false
    }
  }, [activeId, gen])
  const copies = src && list?.id === src.id ? list.copies : []
  if (!src || !copies.length) return null

  const run = async (c: AsideCopy, act: Act, passphrase?: string) => {
    setError(null)
    let text: string
    try {
      text = await readAside(src.id, c.key, passphrase)
    } catch (e) {
      if (e instanceof Error && e.message === NEED_PASSPHRASE) return setAsk({ key: c.key, act })
      return setError({ key: c.key, msg: said(e) })
    }
    setAsk(null)
    setPass('')
    if (act === 'download') {
      downloadText(`linkr-set-aside-${new Date(c.at).toISOString().slice(0, 10)}.yaml`, text, 'application/yaml')
      return toast('Downloaded the copy as plain YAML.')
    }
    const r = parseCollection(text)
    if (!r.ok) return setError({ key: c.key, msg: `This copy can’t be opened as a library (${r.error}). Download it to repair it by hand.` })
    setPending({ kind: 'restore', copy: c, collection: r.collection })
  }
  const submit = (e: FormEvent, c: AsideCopy) => {
    e.preventDefault()
    if (ask) void run(c, ask.act, pass)
  }
  const confirmed = async (p: Pending) => {
    if (p.kind === 'restore') {
      const why = restoreBlocked(useLibrary.getState())
      if (why) return toast.error(`Not restored. ${why}.`)
      if (!replaceLibrary(p.collection)) return toast('Nothing to restore: the library already matches this copy.')
      return toast.success('Restored the set-aside copy.', { label: 'Undo', run: () => useLibrary.getState().undo() })
    }
    if (await deleteAside(src.id, p.copy.key)) toast('Deleted the set-aside copy.')
    else toast.error('Couldn’t delete the copy on this device.')
    setGen((g) => g + 1)
  }

  return (
    <section className="aside-copies" aria-labelledby="src-aside">
      <h3 id="src-aside" className="cap">Set-aside copies</h3>
      <p className="note">
        When this device’s copy of {src.name} can’t be read, it is kept here instead of being overwritten. Restore replaces the open library with it. Download saves it as
        plain, unencrypted YAML; locked copies ask for the passphrase first.
      </p>
      <ul className="srcs">
        {copies.map((c) => (
          <li key={c.key}>
            <div className="src-t">
              <span className="src-n">
                Set aside {when(c.at)}
                {c.locked && <Lock size={12} strokeWidth={1.5} aria-label="Needs the passphrase" />}
              </span>
              <span className="src-k">
                {why(c)} · {kb(c.size)}
              </span>
            </div>
            <div className="src-a">
              <Tooltip label={blockedWhy || 'Replace the open library with this copy (undoable)'}>
                <button type="button" className="btn" {...gate(!!blockedWhy, () => void run(c, 'restore'))} >
                  Restore
                </button>
              </Tooltip>
              <Tooltip label="Save this copy as a plain, unencrypted .yaml file">
                <button type="button" className="btn" onClick={() => void run(c, 'download')}>
                  Download
                </button>
              </Tooltip>
              <Tooltip label="Delete this copy from this device">
                <button type="button" className="btn danger-o" onClick={() => setPending({ kind: 'delete', copy: c })}>
                  Delete
                </button>
              </Tooltip>
            </div>
            {ask?.key === c.key && (
              <form className="src-enc stack" noValidate onSubmit={(e) => submit(e, c)}>
                <SecretField key={c.key} label="Passphrase for this copy" initial="" stored={false} onChange={setPass} hint="Used once to open this copy; not kept." placeholder="Case-sensitive, as you set it" autoComplete="current-password" />
                <div className="form-acts">
                  <Tooltip label="Open the copy with this passphrase (Enter)">
                    <button type="submit" className="btn pri">
                      {ask.act === 'restore' ? 'Open and restore' : 'Open and download'}
                    </button>
                  </Tooltip>
                  <Tooltip label="Leave the copy locked">
                    <button type="button" className="btn" onClick={() => (setAsk(null), setPass(''), setError(null))}>
                      Cancel
                    </button>
                  </Tooltip>
                </div>
              </form>
            )}
            {error?.key === c.key && (
              <p className="form-err" role="alert">
                {error.msg}
              </p>
            )}
          </li>
        ))}
      </ul>
      {pending && (
        <Confirm
          title={pending.kind === 'restore' ? 'Restore this copy?' : 'Delete this copy?'}
          message={
            pending.kind === 'restore'
              ? `Every group and link in the open library is replaced by the copy set aside ${when(pending.copy.at)}. ${undoKey} brings them back; otherwise the restored library saves to ${src.name} like any edit.`
              : `The copy set aside ${when(pending.copy.at)} is deleted from this device. This can’t be undone.`
          }
          confirm={pending.kind === 'restore' ? 'Replace library' : 'Delete copy'}
          confirmTitle={pending.kind === 'restore' ? 'Replace the open library with this copy' : 'Delete this copy for good'}
          danger={pending.kind === 'delete'}
          onConfirm={() => void confirmed(pending)}
          onClose={() => setPending(null)}
        />
      )}
    </section>
  )
}
