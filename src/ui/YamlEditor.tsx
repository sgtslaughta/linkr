import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
import CodeMirror, { EditorView } from '@uiw/react-codemirror'
import { X } from 'lucide-react'
import { BLOCKED, useBlocked, useLibrary } from '../store/library'
import { serializeCollection } from '../model/yaml'
import type { Collection } from '../model/types'
import { STILL_SAFE, checkYaml, explainYaml } from './yamlCheck'
import { formatYaml } from './yamlFormat'
import { editorTheme, errorLine, setErrorLine, yamlExtensions } from './yamlEditorSetup'
import { useShortcutHint } from '../keys/useShortcutHint'
import { Tooltip } from './tooltip/Tooltip'
import { LOCKED, READ_ONLY, READ_ONLY_REASON, useLocked, useReadOnlyWhy } from './readOnly'
import { requestUnlock } from './welcomeRequest'
import { touchOnly } from '../text/undo'

const DEBOUNCE = 400

const extensions = [...yamlExtensions, errorLine, EditorView.contentAttributes.of({ 'aria-describedby': 'yaml-keys' })]

type Draft = { text: string; base: Collection; focused: boolean; error: string | null; warnings: string[] }

/** Live editor over the whole collection. Valid edits apply as one undo step each. */
export function YamlEditor({ onClose }: { onClose(): void }) {
  const collection = useLibrary((s) => s.collection)
  const blocked = useBlocked()
  const readOnly = useLibrary((s) => s.readOnly) || blocked
  const roWhy = useReadOnlyWhy()
  const locked = useLocked()
  const undoKey = useShortcutHint('undo')
  const serialized = useMemo(() => serializeCollection(collection), [collection])
  const [draft, setDraft] = useState<Draft | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<string | null>(null)
  const view = useRef<EditorView | null>(null)

  // The user's text wins while they type, or while the library is still the one it was based on
  // (load() from sync swaps the collection without an edit; stale text must not overwrite it).
  const live = draft && (draft.focused || draft.base === collection) ? draft : null

  const apply = useCallback((final: boolean) => {
    clearTimeout(timer.current)
    const text = pending.current
    if (text === null) return
    const r = checkYaml(text, final)
    setDraft((d) => d && { ...d, error: r.ok ? null : r.error, warnings: r.warnings })
    if (!r.ok) return
    pending.current = null
    const { collection: cur, edit } = useLibrary.getState()
    if (serializeCollection(r.collection) === serializeCollection(cur)) return
    edit((d) => {
      for (const k of Object.keys(d)) if (!(k in r.collection)) delete d[k]
      Object.assign(d, r.collection)
    })
  }, [])
  useEffect(() => () => apply(true), [apply]) // flush on close
  // open: the editor takes focus, so typing goes into the YAML (P1-074)
  useEffect(() => {
    const t = setTimeout(() => view.current?.focus())
    return () => clearTimeout(t)
  }, [])
  const why = live?.error ? explainYaml(live.error) : null
  // tint the failing line (and mark its gutter); cleared once the text reads again
  useEffect(() => void view.current?.dispatch({ effects: setErrorLine.of(why?.line ?? null) }), [why?.line])

  const onChange = (text: string) => {
    const base = useLibrary.getState().collection
    setDraft((d) => ({ text, base, focused: d?.focused ?? false, error: d?.error ?? null, warnings: d?.warnings ?? [] }))
    pending.current = text
    clearTimeout(timer.current)
    timer.current = setTimeout(() => apply(false), DEBOUNCE)
  }
  const focus = (focused: boolean) =>
    setDraft((d) =>
      // a draft based on an older library (load, undo outside) is stale: start over from the current text
      d && (d.focused || d.base === collection) ? { ...d, focused } : { text: serialized, base: collection, focused, error: null, warnings: [] },
    )
  // Replaces the doc in one editor transaction: Ctrl+Z inside the editor reverts it, onChange applies it.
  const format = () => {
    const v = view.current
    if (!v) return
    const text = v.state.doc.toString()
    const r = formatYaml(text)
    if (!r.ok) return setDraft((d) => d && { ...d, error: r.error })
    if (r.text !== text) v.dispatch({ changes: { from: 0, to: text.length, insert: r.text } })
  }
  const onBlur = (e: FocusEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    focus(false)
    apply(true)
  }

  return (
    <section className="yaml" aria-label="YAML editor" onFocus={() => focus(true)} onBlur={onBlur}>
      <div className="yaml-h">
        <span className="cap">linkr.yaml</span>
        <Tooltip label="Re-indent with 2 spaces; comments are kept">
          <button className="btn yaml-fmt" aria-disabled={readOnly || undefined} onClick={readOnly ? undefined : format}>
            Format
          </button>
        </Tooltip>
        <Tooltip label="Close YAML editor">
          <button className="btn icon" onClick={onClose} aria-label="Close YAML editor">
            <X size={16} strokeWidth={1.5} aria-hidden />
          </button>
        </Tooltip>
      </div>
      {/* the verdict sits under the header, in view with the line it names, not below a long file (P3-066) */}
      {why && (
        <div className="yaml-err" role="alert">
          <p className="yaml-err-t">{why.summary}</p>
          <p className="yaml-err-s">{STILL_SAFE}</p>
          {why.detail && (
            <details>
              <summary>Details</summary>
              <pre>{why.detail}</pre>
            </details>
          )}
        </div>
      )}
      {!!live?.warnings.length && (
        <ul className="yaml-warn" role="status">
          {live.warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
      {locked ? (
        <div className="yaml-cm yaml-locked">
          <p className="yaml-help" role="status">{LOCKED}</p>
          <p className="yaml-help"><Tooltip label="Enter the passphrase to open this library"><button type="button" className="btn pri" onClick={requestUnlock}>Unlock</button></Tooltip></p>
        </div>
      ) : (
      <CodeMirror
        className="yaml-cm"
        value={live?.text ?? serialized}
        onChange={onChange}
        extensions={extensions}
        theme={editorTheme}
        onCreateEditor={(v) => (view.current = v)}
        readOnly={readOnly}
        basicSetup={{ syntaxHighlighting: false, autocompletion: false }}
        aria-label="linkr.yaml source"
      />
      )}
      {!locked && !live?.error && !live?.warnings.length && (
        <p className="yaml-help">{blocked ? `${BLOCKED}.` : roWhy ? (roWhy === READ_ONLY ? READ_ONLY_REASON : `${roWhy}.`) : `Valid edits apply after a short pause.${touchOnly() ? '' : ` ${undoKey} outside the editor undoes them.`}`}</p>
      )}
      <p id="yaml-keys" className="yaml-help yaml-keys">Comments are not kept in the saved file. Tab indents, Shift+Tab outdents. Press Esc, then Tab, to leave the editor.</p>
    </section>
  )
}
