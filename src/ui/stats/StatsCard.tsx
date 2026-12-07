import type { CSSProperties, ReactNode } from 'react'
import { ArrowUpRight } from 'lucide-react'
import type { Collection, Group, Id } from '../../model/types'
import { typeName } from '../../model/linkType'
import { useLibrary } from '../../store/library'
import { addToken } from '../../search/query'
import { LOCKED, useLocked } from '../readOnly'
import { requestUnlock } from '../welcomeRequest'
import { groupCounts } from '../../text/count'
import { plural } from '../../text/plural'
import { tagColor } from '../slots/TagDisplay'
import { LinkGlyph } from '../slots/LinkGlyph'
import { AreaChart } from './AreaChart'
import { cachedStats, cumulative, monthDelta, type LibraryStats } from './libraryStats'
import { Tooltip } from '../tooltip/Tooltip'

const num = new Intl.NumberFormat()
const fmt = (n: number) => num.format(n)
const monthName = (d: Date, style: 'long' | 'short') => d.toLocaleString('en', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}) })
/** A share of the links: never a false 0% for a few of many ("<1%"). */
const share = (n: number, of: number) => {
  const p = of ? Math.round((n / of) * 100) : 0
  return n > 0 && p === 0 ? '<1%' : `${p}%`
}

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto', style: 'short' })
/** 'today', 'yesterday', '5 days ago', '3 mo. ago', '2 yr. ago'. */
export function relative(iso: string, now = new Date()): string {
  const days = Math.round((new Date(now.toDateString()).getTime() - new Date(new Date(iso).toDateString()).getTime()) / 864e5)
  if (!Number.isFinite(days)) return ''
  if (days <= 0) return rtf.format(0, 'day') // a clock ahead of this one still reads 'today'
  if (days < 30) return rtf.format(-days, 'day')
  if (days < 365) return rtf.format(-Math.round(days / 30.4), 'month')
  return rtf.format(-Math.round(days / 365), 'year')
}

function Block({ title, aside, low, children }: { title: string; aside?: ReactNode; low?: boolean; children: ReactNode }) {
  return (
    <div className={low ? 'st-block st-low' : 'st-block'}>
      <div className="st-bh">
        <span className="cap">{title}</span>
        {aside && <span className="st-aside">{aside}</span>}
      </div>
      {children}
    </div>
  )
}

/** Added this month, as a count; last month only in the title. Nothing when none were added. */
function DeltaChip({ s }: { s: LibraryStats }) {
  const d = monthDelta(s.months)
  if (!d.now) return null
  const prev = monthName(s.monthStarts[s.monthStarts.length - 2], 'short')
  return (
    <span className="st-delta" title={`vs ${fmt(d.prev)} in ${prev}`}>
      <ArrowUpRight size={12} strokeWidth={2.25} aria-hidden />
      <span>+{fmt(d.now)}<span className="st-vs"> this month</span></span>
    </span>
  )
}

function Hero({ s, name, below }: { s: LibraryStats; name: string; below: number }) {
  const total = cumulative(s.links, s.months)
  const added = s.months.reduce((a, b) => a + b, 0)
  const first = monthName(s.monthStarts[0], 'short')
  const last = monthName(s.monthStarts[s.monthStarts.length - 1], 'short')
  return (
    <div className="st-hero">
      <div className="st-bh">
        <span className="cap">{name === 'Library' ? 'Library' : `Links added · ${name}`}</span>
        <span className="st-aside" title={s.prior === null ? undefined : `${fmt(s.prior)} in the 12 months before`}>+{fmt(added)} in 12 mo</span>
      </div>
      <p className="st-fig">
        <span className="st-big">{fmt(s.links)}</span>
        <span className="st-unit">{s.links === 1 ? 'link' : 'links'}{below > 0 && ` here · ${fmt(below)} in subgroups`}</span>
        <DeltaChip s={s} />
      </p>
      <AreaChart
        values={total}
        from={first}
        to={last}
        format={fmt}
        label={`${name} size, last 12 months: ${fmt(total[0])} at the end of ${monthName(s.monthStarts[0], 'long')}, ${fmt(s.links)} now.`}
      />
      <ul className="sr-only" aria-label="Links added per month">
        {s.months.map((n, i) => <li key={i}>{monthName(s.monthStarts[i], 'long')}: {fmt(n)} added, {fmt(total[i])} total</li>)}
      </ul>
    </div>
  )
}

const SAFE_ID = /^[\w-]+$/
const groupNames = (gs: Group[]): string[] => gs.flatMap((g) => [g.name.toLowerCase(), ...groupNames(g.groups ?? [])])

/** The search a group's Pinned figure runs: `in:#<name>` (what the user reads in the box), its id only when the name is
    shared with another group or holds a quote, which would match more or break the token. */
export function pinnedQuery(c: Collection, g?: Group): string {
  if (!g) return 'is:pinned'
  const unique = !g.name.includes('"') && groupNames(c.groups).filter((n) => n === g.name.toLowerCase()).length === 1
  return addToken('is:pinned', 'in', `#${unique ? g.name : g.id}`)
}

/** A cell: label, figure, tooltip, and an optional search the figure runs (R2: Pinned) with its button name. */
type Cell = [string, number, string?, { run(): void; name: string }?]

function Cells({ cells, label }: { cells: Cell[]; label: string }) {
  return (
    <dl className="st-cells" aria-label={label} data-n={cells.length}>
      {cells.map(([k, v, tip, act]) => (
        <div key={k} title={act && v ? undefined : tip}>
          <dt>{k}</dt>
          <dd>
            {act && v ? (
              <Tooltip label={tip ?? act.name}>
                <button type="button" className="st-run" aria-label={act.name} onClick={act.run}>{fmt(v)}</button>
              </Tooltip>
            ) : (
              fmt(v)
            )}
          </dd>
        </div>
      ))}
    </dl>
  )
}

/** Top tags as tinted tiles: the tag's color washes the surface; text stays on fg tokens. */
function TagTiles({ s }: { s: LibraryStats }) {
  const settings = useLibrary((x) => x.collection.settings)
  return (
    <ol className="st-tiles" aria-label="Top tags">
      {s.topTags.map((t) => (
        <li key={t.key} style={{ '--tag': tagColor(t.key, settings) } as CSSProperties}>
          <span className="st-k" title={t.key}>{t.key}</span>
          <span className="st-tn">{fmt(t.count)}</span>
          <span className="st-pill" title={`${share(t.count, s.links)} of links`}>{share(t.count, s.links)}</span>
        </li>
      ))}
    </ol>
  )
}

function Domains({ s }: { s: LibraryStats }) {
  const max = s.topDomains[0]?.count ?? 1
  return (
    <ol className="st-bars" aria-label="Top domains">
      {s.topDomains.map((r) => (
        <li key={r.key}>
          <LinkGlyph link={r.link} size={14} />
          <span className="st-k" title={r.key}>{r.key}</span>
          <span className="st-track" aria-hidden><i style={{ inlineSize: `${(r.count / max) * 100}%` }} /></span>
          <span className="st-n">{fmt(r.count)}</span>
        </li>
      ))}
    </ol>
  )
}

/** Types meter: the three largest, then the rest as Other. Fills differ in pattern, not only color. */
function Types({ s }: { s: LibraryStats }) {
  const settings = useLibrary((x) => x.collection.settings)
  const head = s.types.slice(0, 3).map((t) => ({ ...t, name: t.key ? typeName(t.key, settings) : 'Untyped' }))
  const rest = s.types.slice(3).reduce((n, t) => n + t.count, 0)
  const parts = rest ? [...head, { key: '…', count: rest, name: 'Other' }] : head
  return (
    <>
      <div className="st-meter" aria-hidden>
        {parts.map((p, i) => <i key={p.key} className={`st-c${i}`} style={{ flexGrow: p.count }} />)}
      </div>
      <ul className="st-legend">
        {parts.map((p, i) => (
          <li key={p.key}>
            <i className={`st-c${i}`} aria-hidden />
            <span className="st-k">{p.name}</span>
            <span className="st-n">{fmt(p.count)}</span>
            <span className="st-n st-pct">{share(p.count, s.links)}</span>
          </li>
        ))}
      </ul>
    </>
  )
}

interface Props {
  /** The group on screen (from the Shell); undefined → the whole library. */
  scope?: Group
  /** Select a link (Last added). Without it the title is plain text. */
  onPick?(linkId: Id, groupId: Id): void
  /** Run a search (the Pinned figure: is:pinned). Without it the figures are plain text. */
  onSearch?(query: string): void
}

/**
 * Stats for the group shown (R5), or the whole library at the root. Colors are theme tokens (and tag colors) only;
 * compact density hides the .st-low blocks.
 */
export function StatsCard({ scope, onPick, onSearch }: Props) {
  const collection = useLibrary((x) => x.collection)
  const locked = useLocked()
  const name = scope?.name ?? 'Library'
  const s = cachedStats(collection, scope)
  const below = scope ? groupCounts(scope).total - s.links : 0
  const last = s.last
  if (locked) {
    return (
      <section className="stats" aria-label={`${name} stats`}>
        <div className="st-hero">
          <span className="cap">{name}</span>
          <p className="st-empty" role="status">{LOCKED}</p>
          <Tooltip label="Enter the passphrase to open this library"><button type="button" className="btn pri" onClick={requestUnlock}>Unlock</button></Tooltip>
        </div>
      </section>
    )
  }
  if (!s.links && !s.archived && !s.trashed) {
    return (
      <section className="stats" aria-label={`${name} stats`}>
        <div className="st-hero">
          <span className="cap">{name}</span>
          <p className="st-fig"><span className="st-big">0</span><span className="st-unit">links</span></p>
          <p className="st-empty">{scope ? 'Stats appear here once this group has links.' : 'Stats appear here once you add links.'}</p>
        </div>
      </section>
    )
  }
  return (
    <section className="stats" aria-label={`${name} stats`}>
      <Hero s={s} name={name} below={below} />
      <Cells
        label="Totals"
        cells={[
          scope ? ['Subgroups', s.groups] : ['Groups', s.groups], ['Tags', s.tags], [
            'Pinned', s.pinned, scope ? `Search the pinned links in ${scope.name}, not its subgroups` : 'Search the pinned links',
            // a group's figure counts its own links: in:#<name> searches exactly those (the id when the name is ambiguous)
            onSearch && (!scope || SAFE_ID.test(scope.id)) ? { run: () => onSearch(pinnedQuery(collection, scope)), name: `Search the ${plural(s.pinned, 'pinned link')}` } : undefined,
          ],
          ['Archived', s.archived, 'Not counted in links'], scope ? ['Nested', below, 'Links inside its subgroups'] : ['Trash', s.trashed, 'Links in Trash'], ['Untagged', s.untagged, 'Links without tags'],
        ]}
      />
      {s.topTags.length > 0 && <Block title="Top tags"><TagTiles s={s} /></Block>}
      {s.topDomains.length > 0 && <Block title="Top domains"><Domains s={s} /></Block>}
      {s.types.length > 0 && <Block title="Types" low><Types s={s} /></Block>}
      {last && (
        <Block title="Last added">
          <div className="st-lastrow">
            <LinkGlyph link={last.link} size={14} />
            {onPick ? (
              <Tooltip label={`Show ${last.link.title}`}>
                <button type="button" className="st-last" onClick={() => onPick(last.link.id, last.groupId)}>
                  {last.link.title}
                </button>
              </Tooltip>
            ) : (
              <span className="st-last">{last.link.title}</span>
            )}
            <time className="st-n" dateTime={last.link.added}>{relative(last.link.added)}</time>
          </div>
        </Block>
      )}
      <Block title="Health" low>
        <Cells
          label="Health"
          cells={[['Duplicates', s.duplicates, 'URLs saved more than once'], ['Empty groups', s.emptyGroups, 'Groups with no links or subgroups']]}
        />
      </Block>
    </section>
  )
}
