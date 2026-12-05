import type { Collection, Group, Link } from '../model/types'

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const secs = (name: string, iso: string) => {
  const t = Date.parse(iso)
  return Number.isNaN(t) ? '' : ` ${name}="${Math.floor(t / 1000)}"`
}

const dates = (o: { added: string; updated: string }) => secs('ADD_DATE', o.added) + secs('LAST_MODIFIED', o.updated)

function linkLines(l: Link, pad: string): string[] {
  const tags = l.tags?.length ? ` TAGS="${esc(l.tags.join(','))}"` : ''
  const short = l.short ? ` SHORTCUTURL="${esc(l.short)}"` : ''
  const out = [`${pad}<DT><A HREF="${esc(l.url)}"${dates(l)}${tags}${short}>${esc(l.title)}</A>`]
  if (l.desc) out.push(`${pad}<DD>${esc(l.desc)}`)
  return out
}

function groupLines(g: Group, depth: number): string[] {
  const pad = '    '.repeat(depth)
  return [
    `${pad}<DT><H3${dates(g)}>${esc(g.name)}</H3>`,
    `${pad}<DL><p>`,
    ...g.links.flatMap((l) => linkLines(l, pad + '    ')),
    ...g.groups.flatMap((s) => groupLines(s, depth + 1)),
    `${pad}</DL><p>`,
  ]
}

export function toNetscape(groups: Group[]): string {
  return [
    '<!DOCTYPE NETSCAPE-Bookmark-file-1>',
    '<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->',
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    '<TITLE>Bookmarks</TITLE>',
    '<H1>Bookmarks</H1>',
    '<DL><p>',
    ...groups.flatMap((g) => groupLines(g, 1)),
    '</DL><p>',
    '',
  ].join('\n')
}

export function toJson(c: Collection): string {
  const { version, settings, groups, trash, ...rest } = c
  return JSON.stringify({ version, settings, groups, trash, ...rest }, null, 2)
}
