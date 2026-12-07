import { Compartment, Decoration, drawSelection, EditorView, MatchDecorator, Prec, RangeSetBuilder, StateEffect, StateField, ViewPlugin, keymap, type Command, type DecorationSet, type ViewUpdate } from '@uiw/react-codemirror'
import { yaml } from '@codemirror/lang-yaml'
import { HighlightStyle, indentUnit, syntaxHighlighting, syntaxTree } from '@codemirror/language'
import { tags as t } from '@lezer/highlight'

/** Token color per syntax kind. --code-* live in forms.css; yamlContrast.test checks them on every theme. */
export const SYNTAX = {
  key: 'var(--code-key)',
  string: 'var(--code-str)',
  number: 'var(--code-num)',
  atom: 'var(--code-bool)', // true/false/null
  comment: 'var(--fg-3)',
  punctuation: 'var(--fg-2)',
} as const

// Colors come from the app tokens so light/dark follow <html data-mode>.
export const editorTheme = EditorView.theme({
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
  '.cm-y-num': { color: SYNTAX.number },
  '.cm-y-atom': { color: SYNTAX.atom },
  // a hairline at every indent step, drawn on the leading spaces
  '.cm-y-indent': { boxShadow: 'inset 1px 0 var(--line-2)' },
  // the line a parse error points at: a tint plus a solid start rule (not color alone)
  '.cm-y-err': { backgroundColor: 'var(--hover)', boxShadow: 'inset 3px 0 var(--bad-fg)' },
})

/** Dispatch with a 1-based line to mark it as the error line, or null to clear. */
export const setErrorLine = StateEffect.define<number | null>()
export const errorLine = StateField.define<DecorationSet>({
  create: () => Decoration.none,
  update(deco, tr) {
    for (const e of tr.effects) {
      if (!e.is(setErrorLine)) continue
      if (e.value === null || e.value < 1 || e.value > tr.state.doc.lines) return Decoration.none
      return Decoration.set([Decoration.line({ class: 'cm-y-err' }).range(tr.state.doc.line(e.value).from)])
    }
    return tr.docChanged ? deco.map(tr.changes) : deco
  },
  provide: (f) => EditorView.decorations.from(f),
})

const highlight = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [t.propertyName, t.definition(t.propertyName)], color: SYNTAX.key, fontWeight: '600' },
    { tag: [t.string, t.content, t.special(t.string)], color: SYNTAX.string },
    { tag: [t.comment, t.lineComment, t.meta], color: SYNTAX.comment, fontStyle: 'italic' },
    { tag: [t.punctuation, t.separator, t.squareBracket, t.brace], color: SYNTAX.punctuation },
    { tag: [t.labelName, t.typeName, t.keyword], color: SYNTAX.atom },
  ]),
)

// YAML 1.2 core schema (the `yaml` package default)
const ATOM = /^(?:true|True|TRUE|false|False|FALSE|null|Null|NULL|~)$/
const NUM = /^(?:[-+]?(?:\.\d+|\d+(?:\.\d*)?)(?:[eE][-+]?\d+)?|0x[0-9a-fA-F]+|0o[0-7]+|[-+]?\.(?:inf|Inf|INF)|\.(?:nan|NaN|NAN))$/

/** Lezer YAML tags every plain scalar as content; split out numbers and true/false/null. */
export function scalarKind(text: string): 'number' | 'atom' | null {
  return ATOM.test(text) ? 'atom' : NUM.test(text) ? 'number' : null
}

const marks = { number: Decoration.mark({ class: 'cm-y-num' }), atom: Decoration.mark({ class: 'cm-y-atom' }) }

function scalars(view: EditorView): DecorationSet {
  const b = new RangeSetBuilder<Decoration>()
  const tree = syntaxTree(view.state)
  for (const { from, to } of view.visibleRanges) {
    tree.iterate({
      from,
      to,
      enter: (n) => {
        if (n.name !== 'Literal' || n.node.parent?.name === 'Key') return
        const kind = scalarKind(view.state.sliceDoc(n.from, n.to))
        if (kind) b.add(n.from, n.to, marks[kind])
      },
    })
  }
  return b.finish()
}

// Default precedence sits inside the (Prec.high) highlighter's spans, so these colors win.
const scalarPlugin = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = scalars(view)
    }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = scalars(u.view)
    }
  },
  { decorations: (v) => v.decorations },
)

// One mark per indent unit, so guides line up with proportional "mono" theme faces too.
const guide = Decoration.mark({ class: 'cm-y-indent' })
const indents = new MatchDecorator({
  regexp: /^ {2,}/g,
  decorate: (add, from, to) => {
    for (let i = from; i + 2 <= to; i += 2) add(i, i + 2, guide)
  },
})
const indentGuides = ViewPlugin.fromClass(
  class {
    decorations: DecorationSet
    constructor(view: EditorView) {
      this.decorations = indents.createDeco(view)
    }
    update(u: ViewUpdate) {
      this.decorations = indents.updateDeco(u, this.decorations)
    }
  },
  { decorations: (v) => v.decorations },
)

/**
 * Lezer YAML keeps the block's indent on Enter; after a bare `key:` the value nests one unit deeper.
 * Anything else falls through to the default insertNewlineAndIndent.
 */
export const enterAfterKey: Command = (view) => {
  const { state } = view
  const r = state.selection.main
  if (state.readOnly || !r.empty || state.selection.ranges.length > 1) return false
  const line = state.doc.lineAt(r.head)
  const before = line.text.slice(0, r.head - line.from)
  if (!/^[^#]*:\s*$/.test(before) || line.text.slice(r.head - line.from).trim()) return false
  const col = /^\s*(?:- +)*/.exec(before)![0].length // the key's column, past any "- " markers
  const insert = '\n' + ' '.repeat(col + 2)
  view.dispatch(state.update({ changes: { from: r.head, insert }, selection: { anchor: r.head + insert.length }, scrollIntoView: true, userEvent: 'input' }))
  return true
}

const REDUCE = '(prefers-reduced-motion: reduce)'
const caret = new Compartment()
const caretCfg = () => drawSelection({ cursorBlinkRate: window.matchMedia?.(REDUCE).matches ? 0 : 1200 })
/** The caret stops blinking under prefers-reduced-motion, following changes while the editor is open (P3-085). */
export const calmCaret = [
  caret.of(caretCfg()),
  ViewPlugin.fromClass(
    class {
      mq = window.matchMedia?.(REDUCE)
      on = () => this.view.dispatch({ effects: caret.reconfigure(caretCfg()) })
      constructor(readonly view: EditorView) {
        this.mq?.addEventListener('change', this.on)
      }
      destroy() {
        this.mq?.removeEventListener('change', this.on)
      }
    },
  ),
]

/** Tab/Shift-Tab indent via the wrapper's indentWithTab; Esc then Tab leaves the editor (CodeMirror's tab-focus mode). */
export const yamlExtensions = [yaml(), indentUnit.of('  '), highlight, scalarPlugin, indentGuides, Prec.high(keymap.of([{ key: 'Enter', run: enterAfterKey }])), EditorView.lineWrapping, calmCaret]
