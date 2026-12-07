import { Fragment, type MouseEvent, type ReactNode } from 'react'
import { openLink } from './openLink'
import { parseNotes, type Inline } from './notesMarkdown'
import { Tooltip } from './tooltip/Tooltip'

const open = (e: MouseEvent<HTMLAnchorElement>, href: string) => {
  if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return // the browser opens it in the background
  e.preventDefault()
  openLink(href)
}

function inline(nodes: Inline[]): ReactNode[] {
  return nodes.map((n, k) => {
    if (typeof n === 'string') return n
    if (n.t === 'code') return <code key={k}>{n.text}</code>
    if (n.t === 'b') return <strong key={k}>{inline(n.c)}</strong>
    if (n.t === 'em') return <em key={k}>{inline(n.c)}</em>
    return (
      <Tooltip label={n.href} key={k}>
        <a href={n.href} target="_blank" rel="noopener noreferrer" onClick={(e) => open(e, n.href)}>
          {n.text}
        </a>
      </Tooltip>
    )
  })
}

/** Link notes as safe markdown (see notesMarkdown.ts): React elements only, never innerHTML. */
export function Markdown({ text }: { text: string }) {
  return (
    <div className="md">
      {parseNotes(text).map((b, k) => {
        if (b.t === 'p')
          return (
            <p key={k}>
              {b.lines.map((l, j) => (
                <Fragment key={j}>
                  {j > 0 && <br />}
                  {inline(l)}
                </Fragment>
              ))}
            </p>
          )
        const items = b.items.map((it, j) => <li key={j}>{inline(it)}</li>)
        return b.t === 'ul' ? <ul key={k}>{items}</ul> : <ol key={k} start={b.start === 1 ? undefined : b.start}>{items}</ol>
      })}
    </div>
  )
}
