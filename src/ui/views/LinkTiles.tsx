import { useCallback, useId, type CSSProperties, type ReactNode } from 'react'
import { rectSortingStrategy, SortableContext } from '@dnd-kit/sortable'
import type { Group, Id, Link, Settings } from '../../model/types'
import { collectLinks } from '../../model/tree'
import type { CardField } from '../../theme/types'
import { useLayout, useResolvedTheme } from '../../theme/useTheme'
import { plural } from '../../text/plural'
import type { Bucket } from '../../views/lens'
import type { RowMenuAt } from './rowPointer'
import { Card, optionId, type CardStyle } from './Card'
import { forgetColumns } from './gridStep'
import { useTileWindow } from './tileWindow'

/** React 19 ref cleanup: a grid that unmounts stops its column ResizeObserver. */
const forgetOnUnmount = (ul: HTMLDivElement | null) => () => {
  if (ul) forgetColumns(ul)
}
import { DENSITY_FIELDS } from './density'
import { Tooltip } from '../tooltip/Tooltip'

export { optionId, typeLabel } from './Card'

interface Props {
  links: Link[]
  settings: Settings
  selectedId: Id | null
  /** `bucket`: which copy was clicked, in a lens */
  onSelect(id: Id, bucket?: number): void
  style: CardStyle
  /** the theme's filter on what the density shows */
  fields: CardField[]
  /** manual order in a plain, editable group view */
  canDrag?: boolean
  /** accessible name of the grid */
  label?: string
  /** right click / long press: the row menu */
  onMenu?: RowMenuAt
  /** open Move to for a link; undefined when read-only */
  onMove?: (id: Id) => void
  /** lens buckets: labelled row groups inside the one grid */
  buckets?: Bucket[] | null
  /** bucket of the active copy of the selected link; -1 when none */
  activeBucket?: number
}

/** The active option: the copy in bucket `at` (Shell resolves it: the clicked copy, else the first). */
export function activeOption(links: Link[], buckets: Bucket[] | null | undefined, selectedId: Id | null, at = -1): string | undefined {
  if (!selectedId) return undefined
  if (!buckets) return links.some((l) => l.id === selectedId) ? optionId(selectedId) : undefined
  return at < 0 ? undefined : optionId(selectedId, at)
}

/** A lens bucket: a labelled row group of the grid (the visible label is presentational; the group carries the name). */
export function BucketGroup({ b, labelId, children, as: El = 'li' }: { b: Bucket; labelId?: string; children: ReactNode; as?: 'li' | 'div' }) {
  return (
    <El role="rowgroup" className="bucket" aria-label={`${b.label}, ${plural(b.links.length, 'link')}`}>
      <div className="bucket-h" aria-hidden>
        <span className="bucket-t" id={labelId}>{b.label}</span>
        <span className="bucket-n">{b.links.length}</span>
      </div>
      {children}
    </El>
  )
}

const LONG = 'Probe '.repeat(60)
/** The fullest card the fields can make: the windowed grid sizes every row to it, so nothing is cut. */
const PROBE: Link = { id: 'probe', url: 'https://probe.invalid/', title: LONG, desc: LONG, notes: LONG, short: 'probe', type: 'article', pinned: true, tags: ['probe-one', 'probe-two', 'probe-three'], icon: 'lucide:link', added: '2026-01-01T00:00:00.000Z', updated: '2026-01-01T00:00:00.000Z' }

/** Links as cards in one grid (aria-activedescendant, row-<id> rows of one cell); density sets size and detail. */
export function LinkTiles({ links, settings, selectedId, onSelect, style, fields, canDrag = false, label = 'Links', onMenu, onMove, buckets, activeBucket = -1 }: Props) {
  const { slots } = useResolvedTheme()
  const layout = useLayout()
  const density = layout.density
  // Grid themes snap cards to their grid cells in the stylesheet: no inline columns there.
  const snapped = slots.grid !== 'none' && style !== 'icon'
  const cols: CSSProperties | undefined =
    typeof layout.columns === 'number' && !snapped ? { gridTemplateColumns: `repeat(${layout.columns}, minmax(0,1fr))` } : undefined
  const active = activeOption(links, buckets, selectedId, activeBucket)
  const allowed = DENSITY_FIELDS[density] ?? DENSITY_FIELDS.comfortable
  const has = (f: CardField) => allowed.includes(f) && fields.includes(f)
  // above ~200 links the plain list renders its visible rows only (lens buckets are small and render whole)
  const { on, setRef, setProbe, slots: tileSlots, ulProps } = useTileWindow(buckets ? [] : links, selectedId, `${style}|${JSON.stringify(layout)}|${slots.grid}|${fields.join()}`)
  const ref = useCallback((ul: HTMLDivElement | null) => (setRef(ul), forgetOnUnmount(ul)), [setRef])
  const uid = useId()
  const bucketLabel = (i: number) => `${uid}b${i}`
  const card = (l: Link, bucket?: number, pos?: { i: number; n: number }, inert?: boolean) => (
    <Card key={l.id} l={l} settings={settings} selected={!inert && l.id === selectedId} style={style} density={density} has={has} canDrag={canDrag && bucket === undefined && !inert} onSelect={onSelect} onMenu={onMenu} onMove={onMove} bucket={bucket} describedBy={bucket === undefined ? undefined : bucketLabel(bucket)} pos={pos} />
  )
  const cls = `tiles tiles-${style}`
  const probe = on && <div ref={setProbe} className={`${cls} tiles-probe`} data-density={density} style={cols} aria-hidden inert>{card(PROBE, undefined, undefined, true)}</div>
  if (buckets) {
    return (
      <div className="tiles-lens" role="grid" aria-multiselectable="true" aria-label={label} tabIndex={0} aria-activedescendant={active}>
        {buckets.map((b, i) => (
          <BucketGroup key={b.key} b={b} labelId={bucketLabel(i)} as="div">
            <div ref={forgetOnUnmount} role="none" className={cls} data-density={density} style={cols}>{b.links.map((l) => card(l, i))}</div>
          </BucketGroup>
        ))}
      </div>
    )
  }
  return (
    <>
    <div ref={ref} className={cls} data-density={density} role="grid" aria-multiselectable="true" aria-label={label} aria-rowcount={tileSlots ? links.length : undefined} tabIndex={0} aria-activedescendant={active} {...ulProps} style={{ ...cols, ...ulProps.style }}>
      <SortableContext items={links.map((l) => l.id)} strategy={rectSortingStrategy}>
        {tileSlots
          ? tileSlots.map((s, k) => ('spacer' in s ? <div key={`sp${k}`} role="none" aria-hidden className="tiles-gap" style={{ gridRow: `span ${s.spacer}` }} /> : card(links[s.i], undefined, { i: s.i, n: links.length })))
          : links.map((l) => card(l))}
      </SortableContext>
    </div>
    {probe}
    </>
  )
}

/** A group's subgroups as tiles under a .sub label; each opens its subgroup. Not part of the link grid. */
export function SubgroupTiles({ group, onSelectGroup }: { group: Group; onSelectGroup(id: Id): void }) {
  const density = useLayout().density
  if (!group.groups.length) return null
  return (
    <div className="tiles tiles-subs" data-density={density} role="group" aria-labelledby="tiles-sub">
      <h2 className="sub" id="tiles-sub">Subgroups</h2>
      {group.groups.map((g) => {
        const n = collectLinks(g, true).length
        return (
          <Tooltip label={`Open ${g.name}`} key={g.id}>
            <button className="tile tile-group" aria-label={`${g.name}, ${plural(n, 'link')}`} onClick={() => onSelectGroup(g.id)}>
              <strong className="tile-t">{g.name}</strong>
              <span className="tile-n" aria-hidden>{n}</span>
            </button>
          </Tooltip>
        )
      })}
    </div>
  )
}
