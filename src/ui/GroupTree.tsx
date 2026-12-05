import type { CSSProperties } from 'react'
import { Folder, Pin } from 'lucide-react'
import type { Group, Id, Settings } from '../model/types'

interface Props {
  groups: Group[]
  settings: Settings
  tagCounts: [string, number][]
  groupId: Id | null
  tag: string | null
  open: boolean
  onGroup(id: Id): void
  onTag(tag: string): void
}

const live = (g: Group) => g.links.filter((l) => !l.archived).length

function Branch({ groups, depth, groupId, onGroup }: { groups: Group[]; depth: number; groupId: Id | null; onGroup(id: Id): void }) {
  return (
    <ul>
      {groups.map((g) => {
        const Icon = g.name === 'Pinned' && depth === 0 ? Pin : Folder
        return (
          <li key={g.id}>
            <button
              className="nav-item"
              style={{ '--depth': depth } as CSSProperties}
              aria-current={g.id === groupId}
              aria-label={`${g.name}, ${live(g)} links`}
              onClick={() => onGroup(g.id)}
            >
              <Icon size={16} strokeWidth={1.5} aria-hidden />
              <span className="name">{g.name}</span>
              <span className="count">{live(g)}</span>
            </button>
            {g.groups.length > 0 && <Branch groups={g.groups} depth={depth + 1} groupId={groupId} onGroup={onGroup} />}
          </li>
        )
      })}
    </ul>
  )
}

export function GroupTree({ groups, settings, tagCounts, groupId, tag, open, onGroup, onTag }: Props) {
  return (
    <nav id="nav" className={`nav${open ? ' open' : ''}`} aria-label="Library">
      <Branch groups={groups} depth={0} groupId={tag ? null : groupId} onGroup={onGroup} />
      {tagCounts.length > 0 && (
        <>
          <span className="cap">Tags</span>
          <ul>
            {tagCounts.map(([t, n]) => (
              <li key={t}>
                <button className="nav-item" aria-pressed={t === tag} aria-label={`Tag ${t}, ${n} links`} onClick={() => onTag(t)}>
                  <i className="swatch" style={{ width: 12, height: 6, background: settings.tags[t]?.color }} aria-hidden />
                  <span className="name">{t}</span>
                  <span className="count">{n}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </nav>
  )
}
