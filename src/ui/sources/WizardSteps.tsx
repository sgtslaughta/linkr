import { count } from '../../storage/checks'
import { plural } from '../../text/plural'
import { KIND_LABEL } from '../../storage/connect'
import type { FirstSync } from '../../storage/setup'
import { useLibrary } from '../../store/library'
import { ChoiceTiles } from '../kit/Choice'
import { Switch } from '../kit/Switch'
import { toDraft } from '../sourceForm'
import { WATCH_LABEL, whereOf } from './kinds'
import { SyncControls } from './SyncControls'
import type { Wiz } from './useWizard'
import { Tooltip } from '../tooltip/Tooltip'

const links = (n: number) => plural(n, 'link')
const useLocalLinks = () => useLibrary((s) => count(s.collection.groups).links)

/** What Finish will do, in one sentence. */
function plan(w: Wiz, local: number): string {
  const there = links(w.result?.remote.links ?? 0)
  switch (w.how) {
    case 'merge': return `Merges this library (${links(local)}) with what is there (${there}) and saves the result there.`
    case 'use': return w.picked && !w.picked.handle ? `Opens a copy of ${w.picked.name} in this browser.` : w.result?.remote.exists ? `Opens the library there (${there}).` : 'Opens it.'
    case 'replace': return w.result?.remote.exists ? `Replaces the ${there} there with this library (${links(local)}).` : `Saves this library (${links(local)}) there.`
    case 'create': return 'Saves a new, empty library there.'
  }
}

/** First sync (when both sides have data) and the sync settings. */
export function SyncStep({ w }: { w: Wiz }) {
  const local = useLocalLinks()
  const there = links(w.result?.remote.links ?? 0)
  return (
    <div className="stack">
      <section className="stack" aria-labelledby="wz-first">
        <h4 id="wz-first" className="cap">First sync</h4>
        {w.choice ? (
          <>
            <ChoiceTiles<FirstSync>
              label="First sync"
              layout="cards"
              value={w.how}
              onChange={(v) => (w.setFirst(v), w.setReplaceOk(false))}
              options={[
                { value: 'merge', title: 'Merge both', desc: `Keeps the links from both sides (${links(local)} here, ${there} there). The same link changed on both sides asks which to keep.` },
                { value: 'use', title: 'Use what’s there', desc: `Opens the ${there} there. This library stays in its current source.` },
                { value: 'replace', title: 'Replace it with this library', desc: `Writes this library (${links(local)}) there, replacing what it holds.` },
              ]}
            />
            {w.how === 'replace' && (
              <div className="warn-box">
                <Switch
                  label={`Yes, replace the ${there} there`}
                  desc={`They are overwritten by this library's ${links(local)}.`}
                  checked={w.replaceOk}
                  onChange={w.setReplaceOk}
                />
              </div>
            )}
          </>
        ) : (
          <p className="note">{plan(w, local)}</p>
        )}
      </section>
      <section className="stack" aria-labelledby="wz-set">
        <h4 id="wz-set" className="cap">Settings</h4>
        <SyncControls value={w.sync} onChange={w.setSync} readOnly={w.readOnly} />
      </section>
    </div>
  )
}

/** "This repo is public…" with a way to encrypt first or go ahead. */
export function RepoWarning({ text, onEncrypt, onPlain }: { text: string; onEncrypt(): void; onPlain(): void }) {
  return (
    <div className="warn-box" role="alert">
      <p>{text}</p>
      <div className="form-acts">
        <Tooltip label="Turn on encryption for this source">
          <button type="button" className="btn pri" onClick={onEncrypt}>
            Encrypt first
          </button>
        </Tooltip>
        <Tooltip label="Save without encryption; anyone with repo access can read it">
          <button type="button" className="btn" onClick={onPlain}>
            Save unencrypted
          </button>
        </Tooltip>
      </div>
    </div>
  )
}

/** Summary card of what will be set up, and what Finish does. */
export function DoneStep({ w, onPlain }: { w: Wiz; onPlain(): void }) {
  const local = useLocalLinks()
  const cfg = toDraft(w.f).cfg
  const ro = w.readOnly || w.f.kind === 'url'
  const rows: [string, string][] = [
    ['Kind', KIND_LABEL[w.f.kind]],
    ['Name', w.f.kind === 'file' && w.picked && !w.f.name.trim() ? w.picked.name : cfg.name],
    ['Location', w.f.kind === 'file' ? (w.picked?.name ?? '') : whereOf(cfg)],
    ['Access', ro ? 'Read-only' : 'Read and write'],
    ['Encrypted', cfg.encrypted ? 'Yes' : 'No'],
    ...(w.syncs
      ? ([
          ['Autosave', w.sync.autosave && !ro ? 'On' : 'Off'],
          ['Watch for changes', WATCH_LABEL[w.sync.watch]],
        ] as [string, string][])
      : []),
  ]
  return (
    <div className="stack">
      <dl className="wz-sum">
        {rows.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <p>{plan(w, local)}</p>
      {w.warn && <RepoWarning text={w.warn} onEncrypt={w.encryptFirst} onPlain={onPlain} />}
    </div>
  )
}
