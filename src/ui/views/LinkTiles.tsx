import { useState, type CSSProperties, type ReactNode } from 'react'
import { ExternalLink } from 'lucide-react'
import type { Group, Id, Link, Settings } from '../../model/types'
import { collectLinks } from '../../model/tree'
import { hostOf, isSafeUrl } from '../../model/url'
import type { CardField, Layout } from '../../theme/types'
import { useLayout, useResolvedTheme } from '../../theme/useTheme'
import { useLongPress } from '../longPress'
import { openLink } from '../openLink'
import { LinkGlyph } from '../slots/LinkGlyph'
import { ShortName } from '../slots/ShortName'
import { TagDisplay } from '../slots/TagDisplay'
import { plural } from '../trashFormat'
import type { Bucket } from '../../views/lens'
import { linkType, typeName } from '../../model/linkType'

type Style = Exclude<Layout['cardStyle'], 'list'>

interface Props {
  links: Link[]
  settings: Settings
  selectedId: Id | null
  /** `bucket`: which copy was clicked, in a lens */
  onSelect(id: Id, bucket?: number): void
  style: Style
  fields: CardField[]
  /** accessible name of the listbox */
  label?: string
  onMove?: (id: Id) => void
  /** lens buckets: labelled groups inside the one listbox */
  buckets?: Bucket[] | null
  /** bucket of the active copy of the selected link; -1 when none */
  activeBucket?: number
}

/** Option id: `row-<id>`, or `row-b<bucket>-<id>` in a lens, where a link can show twice. */
export const optionId = (id: Id, bucket?: number) => (bucket === undefined ? `row-${id}` : `row-b${bucket}-${id}`)

/** The active option: the copy in bucket `at` (Shell resolves it: the clicked copy, else the first). */
export function activeOption(links: Link[], buckets: Bucket[] | null | undefined, selectedId: Id | null, at = -1): string | undefined {
  if (!selectedId) return undefined
  if (!buckets) return links.some((l) => l.id === selectedId) ? optionId(selectedId) : undefined
  return at < 0 ? undefined : optionId(selectedId, at)
}

/** The type cell: the type's name, detected from the host when unset; '' when none. */
export const typeLabel = (l: Link, s: Settings) => {
  const t = linkType(l, s)
  return t ? typeName(t, s) : ''
}

/** A lens bucket: a labelled group (the visible label is presentational; the group carries the name). */
export function BucketGroup({ b, children, as: El = 'li' }: { b: Bucket; children: ReactNode; as?: 'li' | 'div' }) {
  return (
    <El role="group" className="bucket" aria-label={`${b.label}, ${plural(b.links.length, 'link')}`}>
      <div className="bucket-h" aria-hidden>
        <span className="bucket-t">{b.label}</span>
        <span className="bucket-n">{b.links.length}</span>
      </div>
      {children}
    </El>
  )
}

/** Only http(s) previews: never data:, javascript: or file: (isSafeUrl alone allows file: and mailto:). */
const safePreview = (u?: string | null): string | null => (u && /^https?:/i.test(u.trim()) && isSafeUrl(u) ? u : null)

function Preview({ link }: { link: Link }) {
  const src = safePreview(link.preview)
  const [failed, setFailed] = useState<string | null>(null)
  if (!src || failed === src) return <LinkGlyph link={link} size={24} />
  return <img className="tile-preview" src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} />
}

type TileProps = { l: Link; settings: Settings; selected: boolean; style: Style; has: (f: CardField) => boolean; bucket?: number } & Pick<Props, 'onSelect' | 'onMove'>

function Tile({ l, settings, selected, style, has, onSelect, onMove, bucket }: TileProps) {
  const press = useLongPress(onMove && (() => onMove(l.id)))
  const icon = style === 'icon'
  const ty = has('type') ? typeLabel(l, settings) : ''
  return (
    <li id={optionId(l.id, bucket)} role="option" aria-selected={selected} className="tile" onClick={() => onSelect(l.id, bucket)} onDoubleClick={() => openLink(l.url)} {...press}>
      {style === 'preview' && <Preview link={l} />}
      {icon ? (
        <LinkGlyph link={l} size={32} />
      ) : (
        <div className="tile-r">
          {has('icon') && style !== 'preview' && <LinkGlyph link={l} size={24} />}
          {has('type') && ty && <em className="tile-ty">{ty}</em>}
          {has('short') && <span className="tile-sh"><ShortName link={l} /></span>}
        </div>
      )}
      <strong className="tile-t">{l.title}</strong>
      {!icon && has('domain') && <small>{hostOf(l.url)}</small>}
      {!icon && has('desc') && l.desc && <small className="tile-desc">{l.desc}</small>}
      {!icon && has('tags') && !!l.tags?.length && (
        <span className="tags">{l.tags.slice(0, 2).map((t) => <TagDisplay key={t} tag={t} settings={settings} />)}</span>
      )}
      {!icon && has('added') && <small>Added {l.added.slice(0, 10)}</small>}
      {!icon && has('updated') && <small>Updated {l.updated.slice(0, 10)}</small>}
      <button className="btn icon row-open" tabIndex={selected ? 0 : -1} aria-label={`Open ${l.title}`} title={`Open ${l.title} in a new tab`} onClick={(e) => (e.stopPropagation(), openLink(l.url))}>
        <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
      </button>
    </li>
  )
}

/** Links as cards: same listbox semantics as LinkList (aria-activedescendant, row-<id> options). */
export function LinkTiles({ links, settings, selectedId, onSelect, style, fields, label = 'Links', onMove, buckets, activeBucket = -1 }: Props) {
  const { slots } = useResolvedTheme()
  const layout = useLayout()
  // Construction Grid snaps tiles to its grid cells in its stylesheet: no inline columns there.
  const snapped = slots.grid === 'visible' && style === 'tile'
  const cols: CSSProperties | undefined =
    typeof layout.columns === 'number' && !snapped ? { gridTemplateColumns: `repeat(${layout.columns}, minmax(0,1fr))` } : undefined
  const active = activeOption(links, buckets, selectedId, activeBucket)
  const has = (f: CardField) => fields.includes(f)
  const tile = (l: Link, bucket?: number) => (
    <Tile key={l.id} l={l} settings={settings} selected={l.id === selectedId} style={style} has={has} onSelect={onSelect} onMove={onMove} bucket={bucket} />
  )
  if (buckets) {
    return (
      <div className="tiles-lens" role="listbox" aria-label={label} tabIndex={0} aria-activedescendant={active}>
        {buckets.map((b, i) => (
          <BucketGroup key={b.key} b={b} as="div">
            <ul role="none" className={`tiles tiles-${style}`} style={cols}>{b.links.map((l) => tile(l, i))}</ul>
          </BucketGroup>
        ))}
      </div>
    )
  }
  return (
    <ul className={`tiles tiles-${style}`} role="listbox" aria-label={label} tabIndex={0} aria-activedescendant={active} style={cols}>
      {links.map((l) => tile(l))}
    </ul>
  )
}

/** A group's subgroups as tiles under a .sub label; each opens its subgroup. Not part of the link listbox. */
export function SubgroupTiles({ group, onSelectGroup }: { group: Group; onSelectGroup(id: Id): void }) {
  if (!group.groups.length) return null
  return (
    <div className="tiles tiles-subs" role="group" aria-labelledby="tiles-sub">
      <h2 className="sub" id="tiles-sub">Subgroups</h2>
      {group.groups.map((g) => {
        const n = collectLinks(g, true).length
        return (
          <button key={g.id} className="tile tile-group" aria-label={`${g.name}, ${n} links`} title={`Open ${g.name}`} onClick={() => onSelectGroup(g.id)}>
            <strong className="tile-t">{g.name}</strong>
            <span className="tile-n" aria-hidden>{n}</span>
          </button>
        )
      })}
    </div>
  )
}
