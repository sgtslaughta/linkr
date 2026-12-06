import { useMemo, useRef, useState } from 'react'
import { applyImport, defaultImportName, planImport, type DupStrategy, type ImportSummary, type ImportTarget } from '../import/apply'
import { parseImportFile } from '../import/file'
import type { ImportResult } from '../import/types'
import { groupPaths } from '../model/tree'
import type { Id } from '../model/types'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { useImportBlocked } from './LibraryMenu'
import { plural } from './trashFormat'

interface Props {
  open: boolean
  onClose(): void
  initialFile?: { name: string; text: string }
  targetGroupId?: Id
}
type Picked = { name: string; text: string }

const STRATEGIES: { id: DupStrategy; label: string; desc: string }[] = [
  { id: 'skip', label: 'Skip', desc: 'Leave the existing link as it is' },
  { id: 'merge', label: 'Merge', desc: 'Add tags and missing details to the existing link' },
  { id: 'keep', label: 'Keep both', desc: 'Add a second copy' },
]
const dupVerb = (st: DupStrategy, n: number) => (st === 'keep' ? (n === 1 ? 'added as a second copy' : 'added as second copies') : st === 'skip' ? 'skipped' : 'merged')
const BROWSERS = [
  'Chrome, Edge, Brave: Bookmark manager ▸ ⋮ ▸ Export bookmarks',
  'Firefox: Bookmarks ▸ Manage bookmarks ▸ Import and Backup ▸ Export Bookmarks to HTML',
  'Safari: File ▸ Export ▸ Bookmarks',
]

/** Parse plus the checks the parser can't make: an HTML page that isn't a bookmarks export, an empty file. */
function readFile(f: Picked): ImportResult | { error: string } {
  const r = parseImportFile(f.name, f.text)
  if ('error' in r) return r
  if (r.format === 'html' && !/<dl[\s>]/i.test(f.text))
    return { error: 'This file isn’t a browser bookmarks export (no <DL> list found). Export bookmarks as HTML from your browser and choose that file.' }
  if (!r.root.links.length && !r.root.groups.length && !r.skipped.length) return { error: 'This file has no bookmarks in it.' }
  return r
}

/** "2 links in 3 folders" plus duplicates, unsafe links and dropped shortnames. */
function previewParts(s: ImportSummary, folders: number, dups: number, strategy: DupStrategy): [string, string[]] {
  const rest = [`${plural(dups, 'duplicate')} ${dupVerb(strategy, dups)}`]
  if (s.unsafe) rest.push(`${plural(s.unsafe, 'unsafe link')} will be skipped`)
  if (s.shortsDropped) rest.push(`${plural(s.shortsDropped, 'shortname')} already in use will be dropped`)
  return [`${plural(s.added, 'link')} in ${plural(folders, 'folder')}`, rest]
}

export function ImportDialog(p: Props) {
  return p.open ? <ImportBody {...p} /> : null
}

function ImportBody({ onClose, initialFile, targetGroupId }: Props) {
  const collection = useLibrary((s) => s.collection)
  const blocked = useImportBlocked()
  const [file, setFile] = useState<Picked | null>(initialFile ?? null)
  const [readError, setReadError] = useState('')
  const [reading, setReading] = useState(false)
  const [target, setTarget] = useState<string>(targetGroupId ?? 'new')
  const [strategy, setStrategy] = useState<DupStrategy>('skip')
  const input = useRef<HTMLInputElement>(null)
  const newName = defaultImportName(new Date())

  const result = useMemo(() => (file ? readFile(file) : null), [file])
  const paths = useMemo(() => groupPaths(collection.groups), [collection])
  const dest = useMemo<ImportTarget>(
    () => (target !== 'new' && paths.has(target) ? { kind: 'group', groupId: target } : { kind: 'new', name: newName }),
    [target, paths, newName],
  )
  const ok = result && !('error' in result) ? result : null
  const plan = useMemo(() => {
    if (!ok) return null
    const s = planImport(collection, ok, dest, strategy)
    // Keep both counts duplicates as added: a skip plan tells how many there are.
    const dups = strategy === 'merge' ? s.merged : strategy === 'skip' ? s.skipped : planImport(collection, ok, dest, 'skip').skipped
    return { s, dups, folders: s.groups - (dest.kind === 'new' ? 1 : 0) }
  }, [collection, ok, dest, strategy])
  const error = readError || (result && 'error' in result ? result.error : '')
  const nothing = !!plan && !plan.s.added && !plan.s.merged
  const destName = dest.kind === 'new' ? `the new group “${newName}”` : `“${paths.get(dest.groupId)}”`

  const pick = async (f: File) => {
    setReading(true)
    setReadError('')
    try {
      setFile({ name: f.name, text: await f.text() })
    } catch {
      setFile(null)
      setReadError('Could not read that file. Try again, or choose another.')
    } finally {
      setReading(false)
    }
  }

  const run = () => {
    if (!ok || blocked) return
    let s: ImportSummary | undefined
    useLibrary.getState().edit((c) => {
      s = applyImport(c, ok, dest, strategy)
    })
    const { collection: c, select } = useLibrary.getState()
    select({ groupId: dest.kind === 'new' ? (c.groups.at(-1)?.id ?? null) : dest.groupId, linkId: null })
    const merged = s?.merged ? `, merged ${plural(s.merged, 'duplicate')}` : ''
    toast(`Imported ${plural(s?.added ?? 0, 'link')}${merged}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
    onClose()
  }

  const footer = (
    <button
      type="button"
      className="btn pri"
      disabled={!plan || nothing || !!blocked}
      onClick={run}
      title={blocked ?? (!plan ? 'Choose a valid file first' : nothing ? 'Everything in this file is already in your library' : 'Add these links. One Undo (Ctrl+Z) removes the whole import.')}
    >
      Import
    </button>
  )

  return (
    <Dialog open title="Import bookmarks" onClose={onClose} footer={footer}>
      <div className="stack">
        <div className="form-acts">
          <button type="button" className="btn" disabled={reading} onClick={() => input.current?.click()} title="Pick a bookmarks HTML file, or a Linkr .yaml or .json file">
            {reading ? 'Reading…' : file ? 'Choose another file…' : 'Choose file…'}
          </button>
          {file && <span className="imp-file" title={file.name}>{file.name}</span>}
          <input
            ref={input}
            type="file"
            accept=".html,.htm,.yaml,.yml,.json"
            hidden
            aria-label="Bookmarks file"
            onChange={(e) => {
              const f = e.target.files?.[0]
              e.target.value = '' // choosing the same file again still fires change
              if (f) void pick(f)
            }}
          />
        </div>
        {!file && !error && (
          <EmptyState level={3} title="No file chosen" helper="Export bookmarks from your browser as an HTML file, then choose it here.">
            <ul className="imp-how">
              {BROWSERS.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          </EmptyState>
        )}
        {error && (
          <p className="form-err" role="alert">
            {error}
          </p>
        )}
        {plan && (
          <>
            <div className="field">
              <label htmlFor="imp-target">Put into</label>
              <select id="imp-target" value={dest.kind === 'new' ? 'new' : target} onChange={(e) => setTarget(e.target.value)} title="The group that receives the imported folders and links">
                <option value="new">New group “{newName}”</option>
                {[...paths].map(([id, path]) => (
                  <option key={id} value={id}>
                    {path}
                  </option>
                ))}
              </select>
            </div>
            <fieldset className="choice">
              <legend>Duplicates</legend>
              {STRATEGIES.map((s) => (
                <label key={s.id} className="choice-row" title={s.desc}>
                  <input type="radio" name="imp-dup" checked={strategy === s.id} onChange={() => setStrategy(s.id)} aria-description={s.desc} />
                  <span>{s.label}</span>
                </label>
              ))}
            </fieldset>
            <Preview {...plan} strategy={strategy} destName={destName} />
          </>
        )}
      </div>
    </Dialog>
  )
}

function Preview({ s, dups, folders, strategy, destName }: { s: ImportSummary; dups: number; folders: number; strategy: DupStrategy; destName: string }) {
  const [head, rest] = previewParts(s, folders, dups, strategy)
  return (
    <div className="imp-preview" role="status" aria-label="Import preview">
      <p>
        <strong>{head}</strong> will go into {destName}.
      </p>
      <p>{rest.join(' · ')}</p>
      <p className="note">Nothing changes until you choose Import. One Undo removes the whole import.</p>
    </div>
  )
}
