import { useEffect } from 'react'
import { ExternalLink } from 'lucide-react'
import type { Id, Link, Settings } from '../model/types'
import { hostOf, isSafeUrl } from '../model/url'
import { LinkIcon } from '../icons/LinkIcon'

export const catalogNo = (l: Link) => (l.short ? `LR-${l.short.toUpperCase()}` : '')

export function openLink(url: string) {
  if (isSafeUrl(url)) window.open(url, '_blank', 'noopener,noreferrer')
}

export function TagChip({ tag, settings }: { tag: string; settings: Settings }) {
  const color = settings.tags[tag]?.color
  return (
    <span className="tag">
      <i className="swatch" style={color ? { background: color } : undefined} />
      {tag}
    </span>
  )
}

interface Props {
  title: string
  links: Link[]
  hidden: number
  settings: Settings
  selectedId: Id | null
  onSelect(id: Id): void
}

export function LinkList({ title, links, hidden, settings, selectedId, onSelect }: Props) {
  useEffect(() => {
    if (selectedId) document.getElementById(`row-${selectedId}`)?.scrollIntoView?.({ block: 'nearest' })
  }, [selectedId])

  const openAll = () => {
    const n = links.length
    if (n > settings.openTabsConfirmAbove && !window.confirm(`Open ${n} tabs?`)) return
    links.forEach((l) => openLink(l.url))
  }

  const active = links.some((l) => l.id === selectedId) ? `row-${selectedId}` : undefined
  return (
    <main className="main" aria-labelledby="list-title" tabIndex={-1}>
      <div className="mh">
        <h1 id="list-title">{title}</h1>
        <span className="n">{links.length} {links.length === 1 ? 'link' : 'links'}</span>
        {links.length > 0 && (
          <button className="btn pri" onClick={openAll}>
            <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
            Open all in tabs
          </button>
        )}
      </div>
      <div className="cols" aria-hidden>
        <span className="cap">Catalog no.</span>
        <span className="cap">Title</span>
        <span className="cap col-type">Type</span>
        <span className="cap col-tags">Tags</span>
      </div>
      {links.length === 0 ? (
        <p className="empty">No links here.</p>
      ) : (
        <ul className="rows" role="listbox" aria-label={`${title} links`} tabIndex={0} aria-activedescendant={active}>
          {links.map((l) => (
            <li
              key={l.id}
              id={`row-${l.id}`}
              role="option"
              aria-selected={l.id === selectedId}
              className="row"
              onClick={() => onSelect(l.id)}
              onDoubleClick={() => openLink(l.url)}
            >
              <span className="no">{catalogNo(l)}</span>
              <span className="t">
                <span className="fav">
                  <LinkIcon key={l.id + l.url} link={l} size={20} iconService={settings.iconService} />
                </span>
                <span className="title">{l.title}</span>
                <small>{hostOf(l.url)}</small>
              </span>
              <span className="ty col-type">{l.type}</span>
              <span className="tags col-tags">
                {l.tags?.slice(0, 2).map((t) => <TagChip key={t} tag={t} settings={settings} />)}
              </span>
              <button className="btn icon row-open" aria-label={`Open ${l.title}`} onClick={() => openLink(l.url)}>
                <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="ft">
        <span>{links.length} {links.length === 1 ? 'link' : 'links'}{hidden > 0 && ` · ${hidden} archived hidden`}</span>
        <span className="ft-hint">j / k to move · Enter to open</span>
      </div>
    </main>
  )
}
