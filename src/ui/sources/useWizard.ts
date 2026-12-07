import { useRef, useState } from 'react'
import { useLibrary } from '../../store/library'
import { checkSource, type CheckResult, type CheckRow } from '../../storage/checks'
import { repoRisk } from '../../storage/connect'
import { finishSetup, type FirstSync } from '../../storage/setup'
import { canEncrypt, emptyForm, hasErrors, toDraft, validate, type AddKind, type FormErrors, type SourceForm } from '../sourceForm'
import type { Picked } from './ConnectFields'
import { defaultFirstSync, inScope, KIND_TILES, stepsFor, syncsWith, type Scope, type StepId } from './kinds'
import { SYNC_DEFAULTS, type SyncValue } from './SyncControls'

export interface WizardOpts {
  /** Preselected kind: the wizard starts at Connect. */
  kind?: AddKind
  /** Start at Where showing only local or remote kinds ("Show all storage types" lifts it). */
  only?: Scope
  /** No real library yet (first run, the sample): nothing to merge or save from. */
  fresh: boolean
}

const msgOf = (e: unknown) => (e instanceof Error ? e.message : String(e))

/** State of the source setup wizard: form, steps, live checks, first-sync and sync choices, finish. */
export function useWizard({ kind, only, fresh: noLibrary }: WizardOpts) {
  // a library that can't be written (newer format) has nothing to merge or save from either
  const fresh = useLibrary((s) => noLibrary || s.readOnly)
  const [scope, setScope] = useState(only)
  const tiles = KIND_TILES().filter((t) => inScope(t.kind, scope))
  const [f, setF] = useState<SourceForm>(() => ({ ...emptyForm, kind: kind ?? KIND_TILES().find((t) => inScope(t.kind, only))!.kind }))
  const [at, setAt] = useState<StepId>(kind ? 'connect' : 'where')
  const [touched, setTouched] = useState(false)
  const [tried, setTried] = useState(false)
  const [picked, setPicked] = useState<Picked | null>(null)
  /** File and URL sources can't be encrypted here, but can be encrypted already: the passphrase that opens them. */
  const [unlockPass, setUnlockPass] = useState('')
  /** The passphrase that opened the file (any length): an existing one isn't held to the new-passphrase rules. */
  const [opened, setOpened] = useState('')
  const [rows, setRows] = useState<CheckRow[]>([])
  const [result, setResult] = useState<CheckResult | null>(null)
  const [checking, setChecking] = useState(false)
  const [readOnly, setReadOnly] = useState(false)
  const [first, setFirst] = useState<FirstSync | null>(null)
  const [replaceOk, setReplaceOk] = useState(false)
  const [sync, setSync] = useState<SyncValue>(SYNC_DEFAULTS)
  const [warn, setWarn] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const gen = useRef(0)

  const steps = stepsFor(f.kind, !!picked?.handle)
  const syncs = syncsWith(f.kind, !!picked?.handle)
  /** Anything Check found is stale once the connection changes. */
  const stale = () => {
    gen.current++
    setResult(null)
    setRows([])
    setReadOnly(false)
    setFirst(null)
    setReplaceOk(false)
    setWarn('')
  }
  const set = <K extends keyof SourceForm>(k: K) => (v: SourceForm[K]) => {
    setF((p) => ({ ...p, [k]: v }))
    setTouched(true)
    stale()
  }
  const pickKind = (k: AddKind) => {
    if (k === f.kind) return
    setF({ ...emptyForm, kind: k })
    setPicked(null)
    setUnlockPass('')
    setTried(false)
    stale() // choosing a kind enters nothing: Esc still closes at once
  }
  const pickFile = (p: Picked) => {
    setPicked(p)
    setUnlockPass('')
    setTouched(true)
    stale()
  }

  const check = (form: SourceForm) => ({ ...validate(form), ...(opened && form.pass === opened && form.pass2 === opened && { pass: '', pass2: '' }) })
  const errors: FormErrors & { file?: string } = tried ? { ...check(f), file: f.kind === 'file' && !picked ? 'Choose a file, or create a new one.' : '' } : {}
  const connectOk = !hasErrors(check(f)) && (f.kind !== 'file' || !!picked)

  /** The draft to check and finish with; an unlock passphrase goes with file and URL sources. */
  const draftOf = (form: SourceForm, unlock: string) => {
    const d = toDraft(form)
    return { ...d, passphrase: d.passphrase ?? (unlock || undefined) }
  }
  const runCheck = async (form = f, unlock = unlockPass) => {
    const my = ++gen.current
    setChecking(true)
    setResult(null)
    const d = draftOf(form, unlock)
    const r = await checkSource({ cfg: d.cfg, token: d.token, passphrase: d.passphrase, handle: picked?.handle, text: picked?.text }, (rs) => my === gen.current && setRows(rs))
    if (my !== gen.current) return
    setResult(r)
    setChecking(false)
  }
  /** Check found an encrypted file: try this passphrase (kinds that encrypt turn encryption on with it). */
  const unlock = (p: string) => {
    if (canEncrypt(f.kind)) {
      const next = { ...f, encrypt: true, pass: p, pass2: p }
      setF(next)
      setOpened(p)
      return void runCheck(next, '')
    }
    setUnlockPass(p)
    void runCheck(f, p)
  }
  const grant = async () => {
    const h = picked?.handle
    if (h?.requestPermission) await h.requestPermission({ mode: 'readwrite' }).catch(() => 'denied')
    await runCheck()
  }

  const failed = (id: string) => rows.some((r) => r.id === id && r.status === 'fail')
  const writeFailed = failed('write')
  const checkOk = !!result?.canContinue && !failed('encryption') && !failed('library') && (!writeFailed || readOnly)
  const how: FirstSync = first ?? defaultFirstSync(f.kind, !!result?.remote.exists, fresh, readOnly)
  const choice = syncs && !!result?.remote.exists && !fresh && !readOnly

  const go = (s: StepId) => {
    setError('')
    setAt(s)
    if (s === 'check') void runCheck()
  }
  const i = steps.indexOf(at)
  const next = () => {
    if (at === 'connect' && !connectOk) {
      setTried(true)
      // once the verdicts render: the first wrong field gets focus
      // the wizard's own box (.wz), found from where focus is
      const box = document.activeElement?.closest('.wz') ?? document.querySelector('.wz')
      return void setTimeout(() => box?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
    }
    if (at === 'check' && !checkOk) return
    if (at === 'sync' && how === 'replace' && choice && !replaceOk) return setError('Confirm the replace first, or choose another option.')
    go(steps[i + 1])
  }
  const back = () => i > 0 && go(steps[i - 1])
  const continueReadOnly = () => {
    setReadOnly(true)
    go(steps[i + 1])
  }

  /** Finish: warn before an unencrypted write to a public repo, then run the first sync. True → done. */
  const finish = async (plainOk = false, leaveUnsaved = false): Promise<boolean> => {
    setBusy(true)
    setError('')
    try {
      const d = draftOf(f, unlockPass)
      if (picked && !f.name.trim()) d.cfg = { ...d.cfg, name: picked.name }
      if (readOnly) d.cfg = { ...d.cfg, readOnly: true }
      if (syncs) d.cfg = { ...d.cfg, sync: { ...sync, autosave: sync.autosave && !readOnly } }
      if (how !== 'use' && !plainOk) {
        const risk = await repoRisk(d.cfg, d.token)
        if (risk) {
          setWarn(risk)
          return false
        }
      }
      setWarn('')
      await finishSetup(d, how, { handle: picked?.handle, file: picked && !picked.handle ? { name: picked.name, text: picked.text ?? '', created: picked.created } : undefined, leaveUnsaved })
      return true
    } catch (e) {
      setError(msgOf(e))
      return false
    } finally {
      setBusy(false)
    }
  }
  const encryptFirst = () => {
    setWarn('')
    set('encrypt')(true)
    go('connect')
  }

  return {
    f, set, at, steps, go, next, back, touched, errors, tried, picked, pickKind, pickFile, rows, result, checking, runCheck, grant, unlock, tiles, scope, showAll: () => setScope(undefined),
    writeFailed, readOnly, continueReadOnly, checkOk, how, setFirst, choice, replaceOk, setReplaceOk, sync, setSync, syncs, warn,
    encryptFirst, busy, error, finish, fresh,
  }
}
export type Wiz = ReturnType<typeof useWizard>
