import { useEffect, useMemo, useRef, useState } from 'react'
import CodeMirror, { EditorView } from '@uiw/react-codemirror'
import { yaml } from '@codemirror/lang-yaml'
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'
import { X } from 'lucide-react'
import { useLibrary } from '../store/library'
import { parseCollection, serializeCollection } from '../model/yaml'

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

type Draft = { text: string; rev: number; error: string | null; focused: boolean }

/** Live editor over the whole collection. Valid edits apply as one undo step each. */
export function YamlEditor({ onClose }: { onClose(): void }) {
  const collection = useLibrary((s) => s.collection)
  const rev = useLibrary((s) => s.rev)
  const readOnly = useLibrary((s) => s.readOnly)
  const serialized = useMemo(() => serializeCollection(collection), [collection])
  const [draft, setDraft] = useState<Draft | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])

  // Keep the user's text while they type, or while it is invalid and nothing else changed.
  const live = draft && (draft.focused || draft.rev === rev) ? draft : null

  const apply = (text: string) => {
    const r = parseCollection(text)
    const error = !r.ok ? r.error : r.readOnly ? `Version ${r.collection.version} is newer than this app; not applied` : null
    setDraft((d) => d && { ...d, error })
    if (!r.ok || error) return
    const { collection: cur, edit } = useLibrary.getState()
    if (serializeCollection(r.collection) === serializeCollection(cur)) return
    edit((d) => {
      for (const k of Object.keys(d)) if (!(k in r.collection)) delete d[k]
      Object.assign(d, r.collection)
    })
  }

  const onChange = (text: string) => {
    setDraft((d) => ({ text, rev: useLibrary.getState().rev, error: d?.error ?? null, focused: d?.focused ?? false }))
    clearTimeout(timer.current)
    timer.current = setTimeout(() => apply(text), DEBOUNCE)
  }
  const focus = (focused: boolean) =>
    setDraft((d) => (d ? { ...d, focused } : { text: serialized, rev, error: null, focused }))

  return (
    <section className="yaml" aria-label="YAML editor" onFocus={() => focus(true)} onBlur={() => focus(false)}>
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
      {live?.error ? (
        <p className="yaml-err" role="alert">{live.error}</p>
      ) : (
        <p className="yaml-help">{readOnly ? 'Read only: this file is from a newer version.' : 'Valid edits apply after a short pause. Ctrl+Z outside the editor undoes them.'}</p>
      )}
    </section>
  )
}
