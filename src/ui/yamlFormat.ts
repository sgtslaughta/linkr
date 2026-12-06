import { parseDocument } from 'yaml'

export type Formatted = { ok: true; text: string } | { ok: false; error: string }

/** Re-serialise YAML with 2-space indent. Goes through the Document API so comments survive. */
export function formatYaml(text: string): Formatted {
  const doc = parseDocument(text)
  if (doc.errors.length) return { ok: false, error: doc.errors[0].message }
  return { ok: true, text: doc.toString({ indent: 2, lineWidth: 0 }) }
}
