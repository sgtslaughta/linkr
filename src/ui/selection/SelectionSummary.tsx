import { useMemo, type ReactNode } from 'react'
import { findLink } from '../../model/tree'
import type { Settings } from '../../model/types'
import { useLibrary } from '../../store/library'
import { TagDisplay } from '../slots/TagDisplay'
import { plural } from '../../text/plural'
import { BulkActions } from './BulkActions'
import { useSelection } from './store'
import { useMarkSummary } from './pane'

interface Props {
  settings: Settings
  openList(urls: string[]): void
  /** the single-link detail pane, shown below two selected */
  children: ReactNode
}

/** The detail pane with two or more links selected: what they share, where they are, and the bulk actions. */
export function SelectionDetail({ settings, openList, children }: Props) {
  const many = useSelection((s) => s.ids.size >= 2)
  return many ? <Summary settings={settings} openList={openList} /> : children
}

function Summary({ settings, openList }: Omit<Props, 'children'>) {
  useMarkSummary()
  const ids = useSelection((s) => s.ids)
  const c = useLibrary((s) => s.collection)
  const { n, shared, groups } = useMemo(() => {
    const hits = [...ids].flatMap((id) => findLink(c, id) ?? [])
    const shared = hits.reduce<string[] | null>((acc, h) => (acc ?? h.link.tags ?? []).filter((t) => h.link.tags?.includes(t)), null) ?? []
    return { n: hits.length, shared, groups: [...new Set(hits.map((h) => h.group.name))] }
  }, [ids, c])
  return (
    <aside className="detail sel-sum" aria-label="Selection">
      <span className="cap">Selection</span>
      <h2>{plural(n, 'link')}</h2>
      <dl className="sel-facts">
        <dt>Shared tags</dt>
        <dd>{shared.length ? <span className="tags">{shared.map((t) => <TagDisplay key={t} tag={t} settings={settings} />)}</span> : 'None'}</dd>
        <dt>In {plural(groups.length, 'group')}</dt>
        <dd>{groups.slice(0, 6).join(', ')}{groups.length > 6 && `, and ${groups.length - 6} more`}</dd>
      </dl>
      <BulkActions panel openList={openList} />
      <p className="hint d-keys">
        <kbd>Space</kbd> toggles · <kbd>Shift</kbd>+<kbd>↓</kbd> extends · <kbd>Esc</kbd> clears
      </p>
    </aside>
  )
}
