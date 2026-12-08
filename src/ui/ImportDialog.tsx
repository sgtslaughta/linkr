import { useMemo, useRef, useState } from 'react'
import { applyImport, defaultImportName, type DupStrategy, type ImportSummary, type ImportTarget } from '../import/apply'
import { Path } from './kit/Path'
import { groupPaths } from '../model/tree'
import type { Id } from '../model/types'
import { useLibrary } from '../store/library'
import { Dialog } from './kit/Dialog'
import { HelpLink } from './help/HelpLink'
import { EmptyState } from './kit/EmptyState'
import { toast } from './kit/toast'
import { useShortcutHint } from '../keys/useShortcutHint'
import { basePlan, calmError, forStrategy, MAX_IMPORT_BYTES, previewParts, readImportFile, TOO_BIG, type Plan } from './importPreview'
import { useImportBlocked } from './readOnly'
import { Tooltip } from './tooltip/Tooltip'
import { gate } from './kit/gate'
import { plural } from '../text/plural'

interface Props {
  open: boolean
  onClose(): void
  initialFile?: { name: string; text: string }
  targetGroupId?: Id
  /** Opened right after Welcome made a fresh library. */
  fromWelcome?: boolean
}
type Picked = { name: string; text: string }

const STRATEGIES: { id: DupStrategy; label: string; desc: string }[] = [
  { id: 'skip', label: 'Skip', desc: 'Keep the link you have; ignore the one in the file' },
  { id: 'merge', label: 'Merge', desc: 'Add the file’s tags and missing details to the link you have' },
  { id: 'keep', label: 'Keep both', desc: 'Add the file’s link as a second copy' },
]
const BROWSERS: [string, string[]][] = [
  ['Chrome, Edge, Brave', ['Bookmark manager', '⋮', 'Export bookmarks']],
  ['Firefox', ['Bookmarks', 'Manage bookmarks', 'Import and Backup', 'Export Bookmarks to HTML']],
  ['Safari', ['File', 'Export', 'Bookmarks']],
]

export function ImportDialog(p: Props) {
  return p.open ? <ImportBody {...p} /> : null
}

function ImportBody({ onClose, initialFile, targetGroupId, fromWelcome }: Props) {
  const collection = useLibrary((s) => s.collection)
  const undoKey = useShortcutHint('undo')
  const blocked = useImportBlocked()
  const [file, setFile] = useState<Picked | null>(initialFile ?? null)
  const [readError, setReadError] = useState('')
  const [reading, setReading] = useState(false)
  const [target, setTarget] = useState<string>(targetGroupId ?? 'new')
  const [strategy, setStrategy] = useState<DupStrategy>('skip')
  const input = useRef<HTMLInputElement>(null)
  const newName = defaultImportName(new Date())

  const result = useMemo(() => (file ? readImportFile(file.name, file.text) : null), [file])
  const paths = useMemo(() => groupPaths(collection.groups), [collection])
  const dest = useMemo<ImportTarget>(
    () => (target !== 'new' && paths.has(target) ? { kind: 'group', groupId: target } : { kind: 'new', name: newName }),
    [target, paths, newName],
  )
  const ok = result && !('error' in result) ? result : null
  const base = useMemo(() => (ok ? basePlan(collection, ok, dest) : null), [collection, ok, dest])
  const picked = useMemo(
    () => (ok && base && !('error' in base) ? forStrategy(collection, ok, dest, base, strategy) : null),
    [collection, ok, dest, base, strategy],
  )
  const plan = picked && !('error' in picked) ? picked : null
  const error = readError || (result && 'error' in result ? result.error : '') || (base && 'error' in base ? base.error : '') || (picked && 'error' in picked ? picked.error : '')
  const nothing = !!plan && !plan.s.added && !plan.s.merged
  const destName = dest.kind === 'new' ? `the new group “${newName}”` : `“${paths.get(dest.groupId)}”`

  const pick = async (f: File) => {
    setReadError('')
    if (f.size > MAX_IMPORT_BYTES) {
      setFile(null)
      return setReadError(TOO_BIG)
    }
    setReading(true)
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
    try {
      useLibrary.getState().edit((c) => {
        s = applyImport(c, ok, dest, strategy)
      })
    } catch (e) {
      return setReadError(calmError(e))
    }
    const { collection: c, select } = useLibrary.getState()
    select({ groupId: dest.kind === 'new' ? (c.groups.at(-1)?.id ?? null) : dest.groupId, linkId: null })
    const merged = s?.merged ? `, merged ${plural(s.merged, 'duplicate')}` : ''
    toast.success(`Imported ${plural(s?.added ?? 0, 'link')}${merged}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
    onClose()
  }

  const footer = (
    <>
      <HelpLink topic="import-export" />
      <Tooltip label="Close without importing">
        <button type="button" className="btn" onClick={onClose}>Cancel</button>
      </Tooltip>
      <Tooltip label={blocked ?? (!plan ? 'Choose a valid file first' : nothing ? 'Everything in this file is already in your library' : `Add these links. One Undo (${undoKey}) removes the whole import.`)}>
        <button
          type="button"
          className="btn pri"
          {...gate(!plan || nothing || !!blocked, run)}
        >
          Import
        </button>
      </Tooltip>
    </>
  )

  return (
    <Dialog open title="Import bookmarks" onClose={onClose} footer={footer}>
      <div className="stack">
        <div className="form-acts">
          <Tooltip label="Pick a bookmarks HTML file, or a Linkr .yaml or .json file">
            <button type="button" className="btn" aria-disabled={reading || undefined} onClick={reading ? undefined : () => input.current?.click()} >
              {reading ? 'Reading…' : file ? 'Choose another file…' : 'Choose file…'}
            </button>
          </Tooltip>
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
          <EmptyState level={3} title="No file chosen" helper="Choose a bookmarks HTML file exported from your browser, or a Linkr .yaml or .json file.">
            <ul className="imp-how">
              {BROWSERS.map(([who, steps]) => (
                <li key={who}>
                  {who}: <Path steps={steps} />
                </li>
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
              <Tooltip label="The group that receives the imported folders and links">
                <select id="imp-target" value={dest.kind === 'new' ? 'new' : target} onChange={(e) => setTarget(e.target.value)}>
                  <option value="new">New group “{newName}”</option>
                  {[...paths].map(([id, path]) => (
                    <option key={id} value={id}>
                      {path}
                    </option>
                  ))}
                </select>
              </Tooltip>
            </div>
            <fieldset className="choice">
              <legend>Links you already have</legend>
              {STRATEGIES.map((s) => (
                <Tooltip label={s.desc} key={s.id}>
                  <label className="choice-row">
                    <input type="radio" name="imp-dup" checked={strategy === s.id} onChange={() => setStrategy(s.id)} aria-labelledby={`imp-${s.id}-l`} aria-describedby={`imp-${s.id}`} />
                    <span id={`imp-${s.id}-l`}>{s.label}</span>
                    <small id={`imp-${s.id}`}>{s.desc}</small>
                  </label>
                </Tooltip>
              ))}
            </fieldset>
            <Preview plan={plan} strategy={strategy} destName={destName} fromWelcome={fromWelcome} />
          </>
        )}
      </div>
    </Dialog>
  )
}

function Preview({ plan, strategy, destName, fromWelcome }: { plan: Plan; strategy: DupStrategy; destName: string; fromWelcome?: boolean }) {
  const [head, rest, dup] = previewParts(plan, strategy)
  const titles = plan.dupTitles ?? []
  return (
    <div className="imp-preview" role="status" aria-label="Import preview">
      <p>
        <strong>{head}</strong> will go into {destName}.{fromWelcome && ' Your new library lives in this browser.'}
      </p>
      {dup && (titles.length ? (
        <details className="imp-dups">
          <summary>{dup}</summary>
          <ul>
            {titles.slice(0, 100).map((t, i) => <li key={i}>{t}</li>)}
            {titles.length > 100 && <li>and {plural(titles.length - 100, 'more', 'more')}</li>}
          </ul>
        </details>
      ) : <p>{dup}</p>)}
      {rest.length > 0 && <p>{rest.join(' · ')}</p>}
      <p className="note">Nothing changes until you choose Import. One Undo removes the whole import.</p>
    </div>
  )
}
