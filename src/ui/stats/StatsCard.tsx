import type { ReactNode } from 'react'
import type { Id } from '../../model/types'
import { typeName } from '../../model/linkType'
import { useLibrary } from '../../store/library'
import { tagColor } from '../slots/TagDisplay'
import { LinkGlyph } from '../slots/LinkGlyph'
import { cachedStats, type LibraryStats, type Ranked } from './libraryStats'

const num = new Intl.NumberFormat()
const fmt = (n: number) => num.format(n)
const monthName = (d: Date, style: 'long' | 'narrow') => d.toLocaleString('en', { month: style, ...(style === 'long' ? { year: 'numeric' } : {}) })
const plural = (n: number, one: string, many = `${one}s`) => `${fmt(n)} ${n === 1 ? one : many}`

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

function Months({ s }: { s: LibraryStats }) {
  const max = Math.max(...s.months)
  const peak = s.months.indexOf(max)
  const last = s.months.length - 1
  const summary = s.months.map((n, i) => `${monthName(s.monthStarts[i], 'long')}: ${n}`).join(', ')
  return (
    <div className="st-months" role="img" aria-label={`Links added per month, last 12 months. ${summary}`}>
      {s.months.map((n, i) => (
        <div key={i} className={i === last ? 'st-m st-now' : 'st-m'} aria-hidden>
          <span className="st-mv">{max > 0 && (i === peak || i === last) && n > 0 ? n : ''}</span>
          <span className="st-mbar">
            {/* a month with links is never thinner than 2px */}
            <i style={{ blockSize: n ? `max(2px, ${(n / Math.max(1, max)) * 100}%)` : undefined }} />
          </span>
          <span className="st-ml">{monthName(s.monthStarts[i], 'narrow')}</span>
        </div>
      ))}
    </div>
  )
}

function Bars({ rows, label, color, icon }: { rows: Ranked[]; label: string; color(key: string): string | undefined; icon?(key: string): ReactNode }) {
  const max = rows[0]?.count ?? 1
  return (
    <ol className="st-bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key}>
          {icon?.(r.key)}
          <span className="st-k" title={r.key}>{r.key}</span>
          <span className="st-track" aria-hidden>
            <i className={color(r.key) ? 'st-tint' : undefined} style={{ inlineSize: `${(r.count / max) * 100}%`, background: color(r.key) }} />
          </span>
          <span className="st-n">{fmt(r.count)}</span>
        </li>
      ))}
    </ol>
  )
}

/** Types meter: the three largest, then the rest as Other. */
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
          <li key={p.key}><i className={`st-c${i}`} aria-hidden />{p.name}<span className="st-n">{fmt(p.count)}</span></li>
        ))}
      </ul>
    </>
  )
}

function Cells({ cells, label }: { cells: [string, number, string?][]; label: string }) {
  return (
    <dl className="st-cells" aria-label={label}>
      {cells.map(([k, v, tip]) => (
        <div key={k} title={tip}>
          <dt>{k}</dt>
          <dd>{fmt(v)}</dd>
        </div>
      ))}
    </dl>
  )
}

interface Props {
  /** Select a link (Last added). Without it the title is plain text. */
  onPick?(linkId: Id, groupId: Id): void
}

/** Whole-library stats. Colours are theme tokens only; compact density hides the .st-low blocks. */
export function StatsCard({ onPick }: Props) {
  const collection = useLibrary((x) => x.collection)
  const s = cachedStats(collection)
  const added = s.months.reduce((a, b) => a + b, 0)
  const delta = s.prior === null ? null : added - s.prior
  const last = s.last
  return (
    <section className="stats" aria-label="Library stats">
      <div className="st-hero">
        <span className="cap">Library</span>
        <p><span className="st-big">{fmt(s.links)}</span> {s.links === 1 ? 'link' : 'links'}</p>
      </div>
      <Cells
        label="Totals"
        cells={[['Groups', s.groups], ['Tags', s.tags], ['Pinned', s.pinned], ['Archived', s.archived, 'Not counted in links'], ['Trash', s.trashed, 'Links in Trash']]}
      />
      <Block
        title="Added · 12 mo"
        aside={<>{fmt(added)}{delta !== null && <span title={`${plural(s.prior!, 'link')} in the 12 months before`}> · {delta >= 0 ? '+' : '−'}{fmt(Math.abs(delta))} vs prior</span>}</>}
      >
        <Months s={s} />
      </Block>
      {s.topTags.length > 0 && (
        <Block title="Top tags">
          <Bars rows={s.topTags} label="Top tags" color={(t) => tagColor(t, collection.settings)} />
        </Block>
      )}
      {s.topDomains.length > 0 && (
        <Block title="Top domains">
          <Bars
            rows={s.topDomains}
            label="Top domains"
            color={() => undefined}
            icon={(h) => <LinkGlyph link={s.topDomains.find((d) => d.key === h)!.link} size={14} />}
          />
        </Block>
      )}
      {s.types.length > 0 && (
        <Block title="Types" low>
          <Types s={s} />
        </Block>
      )}
      {last && (
        <Block title="Last added" aside={relative(last.link.added)}>
          {onPick ? (
            <button type="button" className="st-last" onClick={() => onPick(last.link.id, last.groupId)} title={`Show ${last.link.title}`}>
              {last.link.title}
            </button>
          ) : (
            <p className="st-last">{last.link.title}</p>
          )}
        </Block>
      )}
      <Block title="Health" low>
        <Cells
          label="Health"
          cells={[['Duplicates', s.duplicates, 'URLs saved more than once'], ['Untagged', s.untagged, 'Links without tags'], ['Empty groups', s.emptyGroups, 'Groups with no links or subgroups']]}
        />
      </Block>
    </section>
  )
}
