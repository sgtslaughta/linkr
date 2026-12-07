import type { ReactNode } from 'react'
import { HELP_MEDIA } from './media'
import { HelpFigure, mediaFile } from './HelpFigure'
import type { HelpMediaInfo } from './types'

// Renders a small markdown subset as React elements. Nothing is ever injected as HTML,
// so any markup in the source shows as text. A line `![alt](help/<file> "caption")` is a figure, but only for a
// bundled file in HELP_MEDIA and with alt text; anything else shows as text too.

type Block =
  | { kind: 'h2' | 'h3' | 'p'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }
  | { kind: 'pre'; text: string }
  | { kind: 'fig'; text: string; alt: string; src: string; caption?: string }

const FIG = /^!\[([^\]]*)\]\((\S+?)(?:\s+"([^"]*)")?\)$/

function blocks(src: string): Block[] {
  const out: Block[] = []
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  let para: string[] = []
  let list: string[] = []
  let ordered = false
  const flush = () => {
    if (para.length) out.push({ kind: 'p', text: para.join(' ') })
    if (list.length) out.push({ kind: ordered ? 'ol' : 'ul', items: list })
    para = []
    list = []
  }
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    if (line.trimStart().startsWith('```')) {
      flush()
      const code: string[] = []
      while (++i < lines.length && !lines[i].trimStart().startsWith('```')) code.push(lines[i])
      out.push({ kind: 'pre', text: code.join('\n') })
      continue
    }
    const fig = FIG.exec(line.trim())
    if (fig) {
      flush()
      out.push({ kind: 'fig', text: line.trim(), alt: fig[1].trim(), src: fig[2], caption: fig[3]?.trim() || undefined })
      continue
    }
    const h = /^(#{2,3})\s+(.*)$/.exec(line)
    const li = /^\s*(-|\d+\.)\s+(.*)$/.exec(line)
    if (h) {
      flush()
      out.push({ kind: h[1].length === 2 ? 'h2' : 'h3', text: h[2] })
    } else if (li) {
      const isOl = li[1] !== '-'
      if (para.length || (list.length && isOl !== ordered)) flush()
      ordered = isOl
      list.push(li[2])
    } else if (!line.trim()) flush()
    else if (list.length) list[list.length - 1] += ` ${line.trim()}`
    else para.push(line.trim())
  }
  flush()
  return out
}

// `code` | [text](target) where target may hold one level of parentheses.
const INLINE = /`([^`]+)`|\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))+)\)/g
const EXTERNAL = /^(https?:\/\/|mailto:)/i
const HELP = /^#\/help\/[a-z0-9-]+$/

function inline(text: string): ReactNode[] {
  const out: ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(INLINE)) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const k = out.length
    if (m[1] !== undefined) out.push(<code key={k}>{m[1]}</code>)
    else if (HELP.test(m[3])) out.push(<a key={k} href={m[3]}>{m[2]}</a>)
    else if (EXTERNAL.test(m[3]))
      out.push(
        <a key={k} href={m[3]} target="_blank" rel="noopener noreferrer">
          {m[2]}
        </a>,
      )
    else out.push(m[2])
    last = m.index + m[0].length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

/** `offset` pushes the headings down (the panel puts its own title above them). `media`: for tests. */
export function HelpBody({ source, offset = 0, media = HELP_MEDIA }: { source: string; offset?: number; media?: Record<string, HelpMediaInfo> }) {
  return (
    <div className="help-body">
      {blocks(source).map((b, i) => {
        if (b.kind === 'fig') {
          const file = mediaFile(b.src, media)
          if (!file || !b.alt) return <p key={i}>{b.text}</p>
          return <HelpFigure key={i} file={file} info={media[file]} alt={b.alt} caption={b.caption} />
        }
        if (b.kind === 'pre')
          return (
            <pre key={i}>
              <code>{b.text}</code>
            </pre>
          )
        if ('items' in b) {
          const List = b.kind
          return (
            <List key={i}>
              {b.items.map((t, j) => (
                <li key={j}>{inline(t)}</li>
              ))}
            </List>
          )
        }
        const Tag = (b.kind[0] === 'h' ? `h${+b.kind[1] + offset}` : b.kind) as 'p'
        return <Tag key={i}>{inline(b.text)}</Tag>
      })}
    </div>
  )
}
