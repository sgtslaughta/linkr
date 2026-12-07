import { search } from '../search/engine'
import type { Collection, Group, Id, Link } from '../model/types'
import type { Command } from './commands'

export type Option =
  | { kind: 'link'; key: string; link: Link }
  | { kind: 'group'; key: string; groupId: Id; path: string }
  | { kind: 'command'; key: string; command: Command }

export interface Section {
  label: string
  options: Option[]
}

const MAX_LINKS = 8
const MAX_GROUPS = 5
const MAX_COMMANDS = 5

/** Pinned, live links in display order; stops at `max` so opening stays cheap at 10k links. */
function pinned(groups: Group[], max: number, out: Link[] = []): Link[] {
  for (const g of groups) {
    for (const l of g.links) {
      if (out.length >= max) return out
      if (l.pinned && !l.archived) out.push(l)
    }
    pinned(g.groups, max, out)
  }
  return out
}

function groupsMatching(groups: Group[], q: string, out: { id: Id; path: string; name: string }[], prefix = '') {
  for (const g of groups) {
    if (out.length >= MAX_GROUPS) return
    const path = prefix ? `${prefix} / ${g.name}` : g.name
    if (g.name.toLowerCase().includes(q)) out.push({ id: g.id, path, name: g.name })
    groupsMatching(g.groups, q, out, path)
  }
}

const firstEnabled = (sections: Section[]) =>
  Math.max(0, sections.flatMap((s) => s.options).findIndex((o) => o.kind !== 'command' || !o.command.disabled))

const wordStarts = (label: string, q: string) => label.toLowerCase().split(/\s+/).some((w) => w.startsWith(q))
/** A command is found by its label, or by another word it answers to ("new" for Add link). */
const found = (c: Command, q: string) => c.label.toLowerCase().includes(q) || !!c.also?.startsWith(q)

/**
 * Palette results by section, plus the option Enter runs: an exact shortname, then an exact
 * group name, then a command whose word starts with the query, else the first enabled option.
 */
export function paletteResults(c: Collection, query: string, commands: Command[], now = new Date()) {
  const q = query.trim()
  const lq = q.toLowerCase()
  const sections: Section[] = []
  const add = (label: string, options: Option[]) => options.length && sections.push({ label, options })

  if (!q) {
    add('Pinned', pinned(c.groups, MAX_LINKS).map((link) => ({ kind: 'link', key: link.id, link })))
    add('Commands', commands.map((command) => ({ kind: 'command', key: command.id, command })))
    return { sections, best: firstEnabled(sections) }
  }

  const hits = search(c, q, now, MAX_LINKS).hits
  const groups: { id: Id; path: string; name: string }[] = []
  groupsMatching(c.groups, lq, groups)
  const cmds = commands.filter((x) => found(x, lq)).slice(0, MAX_COMMANDS)
  add('Links', hits.map(({ link }) => ({ kind: 'link', key: link.id, link })))
  add('Groups', groups.map((g) => ({ kind: 'group', key: g.id, groupId: g.id, path: g.path })))
  add('Commands', cmds.map((command) => ({ kind: 'command', key: command.id, command })))

  // The default leads: its section moves to the top and it heads that section, so the highlight
  // is always the first row on screen (no scrolling to find what Enter will run).
  const exactShort = hits[0]?.link.short?.trim().toLowerCase() === lq
  if (!exactShort) {
    const g = groups.find((x) => x.name.toLowerCase() === lq)
    const cmd = cmds.find((x) => !x.disabled && (wordStarts(x.label, lq) || x.also === lq))
    const target = g ? `group:${g.id}` : cmd ? `command:${cmd.id}` : ''
    const si = sections.findIndex((s) => s.options.some((o) => `${o.kind}:${o.key}` === target))
    if (si >= 0) {
      const [s] = sections.splice(si, 1)
      const oi = s.options.findIndex((o) => `${o.kind}:${o.key}` === target)
      s.options.unshift(...s.options.splice(oi, 1))
      sections.unshift(s)
    }
  }
  return { sections, best: firstEnabled(sections) }
}
