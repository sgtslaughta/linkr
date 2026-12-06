export type Cmp = '>' | '<' | '='
export interface DateFilter {
  field: 'added' | 'updated'
  cmp: Cmp
  date: Date
}
/** `raw` is the token exactly as typed in the query. */
export interface Chip {
  key: string
  value: string
  raw: string
}
export interface Query {
  text: string
  tags: string[]
  types: string[]
  domains: string[]
  inGroups: string[]
  is: ('pinned' | 'archived')[]
  dates: DateFilter[]
  chips: Chip[]
  errors: string[]
}

const OP = /^(tag|type|domain|in|is|added|updated):(.+)$/i
const DAY = 86_400_000
const UNIT_DAYS: Record<string, number> = { d: 1, w: 7, m: 30, y: 365 }

/** Split on whitespace outside double quotes; an unclosed quote runs to the end. */
function tokenize(q: string): string[] {
  const out: string[] = []
  let cur = ''
  let quoted = false
  for (const ch of q) {
    if (ch === '"') quoted = !quoted
    if (!quoted && /\s/.test(ch)) {
      if (cur) out.push(cur)
      cur = ''
    } else cur += ch
  }
  if (cur) out.push(cur)
  return out
}

function parseDate(
  field: 'added' | 'updated',
  value: string,
  now: Date,
): DateFilter | null {
  const m = /^([<>])?(.+)$/.exec(value)
  if (!m) return null
  const prefix = m[1] as '<' | '>' | undefined
  const rest = m[2]
  const rel = /^(\d+)([dwmy])$/.exec(rest)
  if (rel) {
    const date = new Date(now.getTime() - Number(rel[1]) * UNIT_DAYS[rel[2]] * DAY)
    return isNaN(date.getTime()) ? null : { field, cmp: prefix ?? '>', date }
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(rest)) {
    const date = new Date(`${rest}T00:00:00Z`)
    if (!isNaN(date.getTime()) && date.toISOString().startsWith(rest))
      return { field, cmp: prefix ?? '=', date }
  }
  return null
}

export function parseQuery(q: string, now: Date): Query {
  const r: Query = {
    text: '', tags: [], types: [], domains: [], inGroups: [],
    is: [], dates: [], chips: [], errors: [],
  }
  const text: string[] = []
  for (const raw of tokenize(q)) {
    const m = OP.exec(raw)
    const value = m ? m[2].replace(/"/g, '').trim() : ''
    if (!m || !value) {
      text.push(raw)
      continue
    }
    const key = m[1].toLowerCase()
    r.chips.push({ key, value, raw })
    if (key === 'tag') r.tags.push(value)
    else if (key === 'type') r.types.push(value)
    else if (key === 'domain') r.domains.push(value.toLowerCase().replace(/^www\./, ''))
    else if (key === 'in') r.inGroups.push(value)
    else if (key === 'is') {
      const v = value.toLowerCase()
      if (v === 'pinned' || v === 'archived') r.is.push(v)
      else r.errors.push(`Unknown filter “is:${value}”. Use is:pinned or is:archived.`)
    } else {
      const f = parseDate(key as 'added' | 'updated', value, now)
      if (f) r.dates.push(f)
      else r.errors.push(`Unrecognized date “${value}” in ${key}:${value}`)
    }
  }
  r.text = text.join(' ')
  return r
}

export function addToken(q: string, key: string, value: string): string {
  const v = value.replace(/"/g, '').trim()
  if (!v) return q
  const tok = `${key}:${/\s/.test(v) ? `"${v}"` : v}`
  if (tokenize(q).includes(tok)) return q
  return q.trim() ? `${q.trim()} ${tok}` : tok
}

export function removeToken(q: string, raw: string): string {
  return tokenize(q).filter((t) => t !== raw).join(' ')
}
