import { useCallback, useEffect, useMemo, useRef, useState, type FocusEvent } from 'react'
import CodeMirror, { EditorView } from '@uiw/react-codemirror'
import { yaml } from '@codemirror/lang-yaml'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { X } from 'lucide-react'
import { useLibrary } from '../store/library'
import { serializeCollection } from '../model/yaml'
import type { Collection } from '../model/types'
import { checkYaml } from './yamlCheck'
import { useShortcutHint } from '../keys/useShortcutHint'

const DEBOUNCE = 400

// Colours come from the app tokens so light/dark follow <html data-mode>.
const theme = EditorView.theme({
  '&': { height: '100%', color: 'var(--fg)', backgroundColor: 'var(--bg)', fontSize: '12px' },
  '&.cm-focused': { outline: 'none' },
  '.cm-scroller': { fontFamily: 'var(--mono)', lineHeight: '1.6' },
  '.cm-content': { caretColor: 'var(--fg)' },
  '.cm-cursor': { borderLeftColor: 'var(--fg)' },
  '.cm-gutters': { backgroundColor: 'var(--bg)', color: 'var(--fg-3)', border: 'none', borderRight: '1px solid var(--line-2)' },
  '.cm-activeLine, .cm-activeLineGutter': { backgroundColor: 'var(--hover)' },
  '&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection': { backgroundColor: 'var(--code-sel) !important' },
  '.cm-matchingBracket': { backgroundColor: 'var(--chip)', outline: '1px solid var(--line-3)' },
  '.cm-foldPlaceholder': { backgroundColor: 'var(--chip)', border: 'none', color: 'var(--fg-2)' },
})
const highlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [t.propertyName, t.definition(t.propertyName)], color: 'var(--fg)', fontWeight: '700' },
    { tag: [t.string, t.content], color: 'var(--fg-2)' },
    { tag: [t.number, t.bool, t.null, t.atom], color: 'var(--code-lit)' },
    { tag: [t.comment, t.meta], color: 'var(--fg-3)', fontStyle: 'italic' },
    { tag: [t.punctuation, t.separator, t.squareBracket, t.brace], color: 'var(--fg-3)' },
  ]),
)
const extensions = [yaml(), highlight, EditorView.lineWrapping]

type Draft = { text: string; base: Collection; focused: boolean; error: string | null; warnings: string[] }

/** Live editor over the whole collection. Valid edits apply as one undo step each. */
export function YamlEditor({ onClose }: { onClose(): void }) {
  const collection = useLibrary((s) => s.collection)
  const readOnly = useLibrary((s) => s.readOnly)
  const undoKey = useShortcutHint('undo')
  const serialized = useMemo(() => serializeCollection(collection), [collection])
  const [draft, setDraft] = useState<Draft | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const pending = useRef<string | null>(null)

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
  const onBlur = (e: FocusEvent) => {
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return
    focus(false)
    apply(true)
  }

  return (
    <section className="yaml" aria-label="YAML editor" onFocus={() => focus(true)} onBlur={onBlur}>
      <div className="yaml-h">
        <span className="cap">linkr.yaml</span>
        <button className="btn icon" onClick={onClose} aria-label="Close YAML editor" title="Close YAML editor">
          <X size={16} strokeWidth={1.5} aria-hidden />
        </button>
      </div>
      <CodeMirror
        className="yaml-cm"
        value={live?.text ?? serialized}
        onChange={onChange}
        extensions={extensions}
        theme={theme}
        readOnly={readOnly}
        basicSetup={{ syntaxHighlighting: false, autocompletion: false }}
        aria-label="linkr.yaml source"
      />
      {live?.error && <p className="yaml-err" role="alert">{live.error}</p>}
      {!!live?.warnings.length && (
        <ul className="yaml-warn" role="status">
          {live.warnings.map((w) => <li key={w}>{w}</li>)}
        </ul>
      )}
      {!live?.error && !live?.warnings.length && (
        <p className="yaml-help">{readOnly ? 'Read only: this file is from a newer version.' : `Valid edits apply after a short pause. ${undoKey} outside the editor undoes them.`}</p>
      )}
    </section>
  )
}
