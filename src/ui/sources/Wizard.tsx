import { useEffect, useRef, type ReactNode } from 'react'
import { Cloud, FileCode, FileText, FolderGit2, Globe, HardDrive } from 'lucide-react'
import { KIND_LABEL } from '../../storage/connect'
import { ChoiceTiles } from '../kit/Choice'
import { Stepper } from '../kit/Stepper'
import { toast } from '../kit/toast'
import { useLibrary } from '../../store/library'
import { useSwitchGuard } from '../SwitchGuard'
import { Field } from '../Sheet'
import { toDraft, type AddKind } from '../sourceForm'
import { CheckRows } from './CheckRows'
import { TriedContext } from '../kit/CheckNote'
import { EncryptFields, FilePick, KindFields } from './ConnectFields'
import { STEP_LABEL } from './kinds'
import { useWizard, type WizardOpts, type Wiz } from './useWizard'
import { DoneStep, SyncStep } from './WizardSteps'
import { HelpLink } from '../help/HelpLink'
import { Tooltip } from '../tooltip/Tooltip'

/** The help topic that explains each storage kind. */
const KIND_TOPIC: Record<AddKind, string> = {
  gist: 'storage-github',
  'github-file': 'storage-github',
  'gitlab-snippet': 'storage-gitlab',
  'gitlab-file': 'storage-gitlab',
  s3: 'storage-s3',
  url: 'storage-url',
  file: 'storage-file',
  idb: 'storage-device',
}

const I = { size: 20, strokeWidth: 1.5 } as const
const KIND_ICON: Record<AddKind, ReactNode> = {
  gist: <FileCode {...I} />,
  'github-file': <FolderGit2 {...I} />,
  'gitlab-snippet': <FileCode {...I} />,
  'gitlab-file': <FolderGit2 {...I} />,
  s3: <Cloud {...I} />,
  file: <FileText {...I} />,
  idb: <HardDrive {...I} />,
  url: <Globe {...I} />,
}

interface Props extends WizardOpts {
  /** After Finish succeeded. */
  onDone(): void
  /** Lets the dialog ask before discarding a touched form. */
  touchedRef?: { current: boolean }
  /** Back from the first step leaves the wizard (Welcome's ways to start, the list of sources): the one way back. */
  onExit?: { tip: string; run(): void }
}

/** Add-a-source wizard: Where → Connect → Check → Sync (if it syncs) → Done. */
export function Wizard({ onDone, touchedRef, onExit, ...opts }: Props) {
  const w = useWizard(opts)
  const body = useRef<HTMLFormElement>(null)
  useEffect(() => {
    if (touchedRef) touchedRef.current = w.touched
  })
  // a new step: focus its heading, so screen readers hear where they are
  useEffect(() => {
    body.current?.querySelector<HTMLElement>('h3')?.focus()
  }, [w.at])
  const { guard, dialog } = useSwitchGuard()
  const finish = async (plainOk?: boolean, leave?: boolean) => {
    const name = w.f.name.trim() || w.picked?.name || toDraft(w.f).cfg.name
    if (await w.finish(plainOk, leave)) {
      // the open after Finish reports its trouble in the status (offline, error, locked): say that, not success
      const { status, statusMessage } = useLibrary.getState()
      if (status === 'error' || status === 'offline') toast.error(`${name} was added, but: ${statusMessage}`)
      // App asks for the passphrase once this dialog closes
      else if (status === 'locked') toast.error(`${name} was added, but it’s still locked. Enter its passphrase to open it.`)
      else toast.success(w.how === 'use' ? `Opened ${name}.` : w.how === 'create' ? `${name} is ready. Your library lives there now.` : `Saved the library to ${name}.`)
      onDone()
    }
  }
  const last = w.at === 'done'
  const blocked = (w.at === 'check' && !w.checkOk) || w.busy
  return (
    <div className="wz">
      <Stepper steps={w.steps.map((id) => ({ id, label: STEP_LABEL[id] }))} current={w.steps.indexOf(w.at)} onGo={(i) => w.go(w.steps[i])} />
      <form
        className="wz-b"
        ref={body}
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          // opening another library replaces this one: unsaved edits are asked about first
          if (!last) w.next()
          else if (w.how === 'use' && !w.fresh) guard((leave) => void finish(false, leave))
          else void finish()
        }}
      >
        <Body w={w} onPlain={() => void finish(true)} />
        {w.error && (
          <p className="form-err" role="alert">
            {w.error}
          </p>
        )}
        <div className="wz-f">
          {(w.at !== 'where' || onExit) && (
            <Tooltip label={w.at !== 'where' ? 'Previous step' : onExit!.tip}>
              <button type="button" className="btn" onClick={w.at !== 'where' ? w.back : onExit!.run}>
                Back
              </button>
            </Tooltip>
          )}
          {w.at === 'check' && w.writeFailed && !w.readOnly && w.result?.canContinue && (
            <Tooltip label="Use this source without saving to it">
              <button type="button" className="btn" onClick={w.continueReadOnly}>
                Continue read-only
              </button>
            </Tooltip>
          )}
          <Tooltip label={last ? 'Finish setting up this source (Enter)' : 'Next step (Enter)'}>
            <button type="submit" className="btn pri" disabled={blocked}>
              {w.busy ? 'Working…' : last ? (w.how === 'use' ? 'Open library' : 'Save library here') : 'Continue'}
            </button>
          </Tooltip>
        </div>
      </form>
      {dialog}
    </div>
  )
}

function Heading({ children }: { children: string }) {
  return (
    <h3 className="wz-h" tabIndex={-1}>
      {children}
    </h3>
  )
}

function Body({ w, onPlain }: { w: Wiz; onPlain(): void }) {
  switch (w.at) {
    case 'where':
      return (
        <>
          <Heading>Where should the library live?</Heading>
          <ChoiceTiles
            label="Where the linkr.yaml lives"
            value={w.f.kind}
            onChange={w.pickKind}
            options={w.tiles.map((t) => ({ value: t.kind, title: KIND_LABEL[t.kind], desc: t.desc, badges: t.badges, icon: KIND_ICON[t.kind] }))}
          />
          {w.scope && (
            <Tooltip label="Show every place the library can live">
              <button type="button" className="btn wz-alt" onClick={w.showAll}>
                Show all storage types
              </button>
            </Tooltip>
          )}
        </>
      )
    case 'connect':
      return (
        <>
          <div className="wz-hrow">
            <Heading>{`Connect: ${KIND_LABEL[w.f.kind]}`}</Heading>
            <HelpLink topic={KIND_TOPIC[w.f.kind]} />
          </div>
          <TriedContext.Provider value={w.tried}>
            <div className="stack">
              {w.f.kind === 'file' && <FilePick picked={w.picked} onPick={w.pickFile} error={w.errors.file || undefined} />}
              <KindFields f={w.f} set={w.set} errors={w.errors} />
              <Field label="Name" value={w.f.name} onChange={w.set('name')} hint="Optional. How this source appears in the list." placeholder="Work links" />
              <EncryptFields f={w.f} set={w.set} errors={w.errors} />
              {w.f.kind === 'url' && (
                <Tooltip label="Open a linkr.yaml from this computer instead">
                  <button type="button" className="btn wz-alt" onClick={() => w.pickKind('file')}>
                    Open a file instead…
                  </button>
                </Tooltip>
              )}
            </div>
          </TriedContext.Provider>
        </>
      )
    case 'check':
      return (
        <>
          <Heading>Check the connection</Heading>
          <CheckRows rows={w.rows} busy={w.checking} onAgain={() => void w.runCheck()} onGrant={() => void w.grant()} onPassphrase={w.unlock} />
          {w.writeFailed && w.result?.canContinue && !w.readOnly && (
            <p className="note warn">Linkr can read this source but not save to it. Fix the access and check again, or continue read-only.</p>
          )}
        </>
      )
    case 'sync':
      return (
        <>
          <Heading>Sync</Heading>
          <SyncStep w={w} />
        </>
      )
    case 'done':
      return (
        <>
          <Heading>Ready</Heading>
          <DoneStep w={w} onPlain={onPlain} />
        </>
      )
  }
}
