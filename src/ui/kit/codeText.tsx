import { Fragment, type ReactNode } from 'react'

/**
 * Plain copy with `backtick` spans as <code> (Q1: typed commands read as code, in --mono-code). ``double`` backticks
 * hold a span that itself has backticks: ``` `` `code` `` ``` shows `code`. `mark` renders each text and code part
 * (search highlights inside code too).
 */
export function codeText(s: string, mark?: (part: string) => ReactNode): ReactNode {
  const parts = s.split(/``\s?(.+?)\s?``|`([^`]+)`/)
  if (parts.length === 1) return mark ? mark(s) : s
  // split with 2 groups: text, group1, group2, text, …
  const out: ReactNode[] = []
  const m = (p: string) => (mark ? mark(p) : p)
  for (let i = 0; i < parts.length; i += 3) {
    if (parts[i]) out.push(<Fragment key={`t${i}`}>{m(parts[i])}</Fragment>)
    const code = parts[i + 1] ?? parts[i + 2]
    if (code !== undefined) out.push(<code key={i}>{m(code)}</code>)
  }
  return <Fragment>{out}</Fragment>
}

/** The same copy as plain text (a title attribute, an aria string): backticks dropped. */
export const plainText = (s: string) => s.replace(/``\s?(.+?)\s?``|`([^`]+)`/g, (_, a, b) => a ?? b)
