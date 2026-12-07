import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, Folder, Plus, Search, Shapes } from 'lucide-react'
import { Glyph } from '../../icons/Glyph'
import { collectLinks, groupPaths } from '../../model/tree'
import type { Group, Id, Link } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { useLibrary } from '../../store/library'
import { useSlots } from '../../theme/useTheme'
import { plural } from '../../text/plural'
import { FlapCount, FlapText } from './Flap'
import { GridNumeral } from './GridNumeral'
import { Odometer, Ticker, Typed, charCount, motionKey, useTitleMotion } from './TitleMotion'
import { Tip } from '../tooltip/Tip'
import { Tooltip } from '../tooltip/Tooltip'

interface Props {
  /** null in search mode and smart collections: title and count only */
  group: Group | null
  title: string
  /** the links the list shows (a group's own live links) */
  links: Link[]
  /** every match when `links` is a capped search result; defaults to links.length */
  total?: number
  /** rows left by the table's column filters: counted instead, as matches */
  shown?: number
  /** what Open all opens; defaults to the group's (and its subgroups') safe URLs */
  openCount?: number
  /** tooltip for Open all; defaults to the group wording */
  openTitle?: string
  onOpenAll(): void
  /** undefined when links can't be added here (read-only, search) */
  onAdd?: () => void
  onAutoGroup?: () => void
  onSelectGroup(id: Id): void
  /** back to the library (clears the chosen group) */
  onHome?: () => void
  /** lens select and view switcher, at the end of the action row */
  tools?: ReactNode
}

type ActProps = Pick<Props, 'title' | 'onHome' | 'onOpenAll' | 'onAdd' | 'onAutoGroup' | 'tools'> & { openCount: number; openTitle?: string }

/** Open all / Add link / Auto-group: the same row under every header style. */
function Actions({ title, onHome, openCount, openTitle, onOpenAll, onAdd, onAutoGroup, tools }: ActProps) {
  if (!openCount && !onAdd && !onAutoGroup && !tools && !onHome) return null
  return (
    <div className="gh-acts">
      {onHome && (
        <Tooltip label="Back to the whole library">
          <button className="btn" onClick={onHome}>
            <ArrowLeft size={16} strokeWidth={1.5} aria-hidden />
            Back to Library
          </button>
        </Tooltip>
      )}
      {openCount > 0 && (
        <Tip id="openAll" label={openTitle}>
          <button className="btn pri" onClick={onOpenAll}>
            <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
            Open all {openCount} in tabs
          </button>
        </Tip>
      )}
      {onAdd && (
        <Tip id="addLink">
          <button className="btn" onClick={onAdd} aria-label={`Add link to ${title}`}>
            <Plus size={16} strokeWidth={1.5} aria-hidden />
            Add link
          </button>
        </Tip>
      )}
      {onAutoGroup && (
        <Tip id="autoGroup">
          <button className="btn" onClick={onAutoGroup}>
            <Shapes size={16} strokeWidth={1.5} aria-hidden />
            Auto-group
          </button>
        </Tip>
      )}
      {tools}
    </div>
  )
}

/** Sign-band title: the arrow is bound to the last word (nowrap), so it stays beside a wrapped title.
    `typed`: one span per character for the 'type' motion (TitleMotion.tsx). */
function SignTitle({ title, typed }: { title: string; typed: boolean }) {
  const cut = title.trimEnd().lastIndexOf(' ')
  const head = cut > 0 ? title.slice(0, cut + 1) : ''
  const last = title.slice(cut + 1)
  return (
    <h1 id="list-title" className="gh-h1" title={title} style={typed ? ({ '--n': charCount(title) } as CSSProperties) : undefined}>
      {/* one inline run: the clamp box (-webkit-box) would blockify separate children onto their own lines */}
      <span className="gh-run">
        {head && (typed ? <Typed text={head} /> : head)}
        <span className="gh-last">
          {typed ? <Typed text={last} from={charCount(head)} end /> : last}
          <ArrowRight className="gh-arrow" size={30} strokeWidth={2.5} aria-hidden />
        </span>
      </span>
    </h1>
  )
}

export function GroupHeader({ group, title, links, total = links.length, shown, openCount, openTitle, onOpenAll, onAdd, onAutoGroup, onSelectGroup, onHome, tools }: Props) {
  const variant = useSlots().header
  const groups = useLibrary((s) => s.collection.groups)
  const path = useMemo(() => (group ? `Library / ${groupPaths(groups).get(group.id) ?? group.name}` : null), [groups, group])
  const all = useMemo(() => (group ? collectLinks(group, true) : null), [group])
  const subs = useMemo(() => (group?.groups ?? []).map((g) => ({ id: g.id, name: g.name, n: collectLinks(g, true).length })), [group])
  const sum = shown ?? (all ? all.length : total)
  const own = shown ?? (group ? links.length : total)
  const here = shown === undefined && group // counts split into here / below
  const mk = motionKey(group?.id ?? null, title)
  const n = shown ?? total // the plain header's count: this list's links
  const { motion, play, from } = useTitleMotion(mk, variant === 'plain' ? n : sum)
  const mh = (cls: string) => `mh gh${cls}${play ? ' tm-play' : ''}`
  const acts = (
    <Actions
      title={title}
      onHome={onHome}
      openCount={openCount ?? (all ?? links).filter((l) => isSafeUrl(l.url)).length}
      openTitle={openTitle}
      onOpenAll={onOpenAll}
      onAdd={onAdd}
      onAutoGroup={onAutoGroup}
      tools={tools}
    />
  )
  const typed = motion === 'type'
  const flap = motion === 'flap' && play // the board is drawn only while it plays: the text alone otherwise
  const heading = flap
    ? <h1 key={mk} id="list-title" className="gh-h1 flap-h" title={title}><FlapText text={title} /></h1>
    : typed
    ? <h1 key={mk} id="list-title" className="gh-h1" title={title} style={{ '--n': charCount(title) } as CSSProperties}><Typed text={title} end /></h1>
    : <h1 key={mk} id="list-title" className="gh-h1" title={title}>{title}</h1>
  // 'stamp' draws its marker rule on a wrapper: the title's own box clips (line clamp, the wipe)
  const h1 = motion === 'stamp' ? <div key={mk} className="tm-hw">{heading}</div> : heading
  const subgroups = plural(subs.length, 'subgroup')

  if (variant === 'monumental-count') {
    return (
      <div className={mh(' gh-mono')}>
        <div className="gh-top">
          <div className="gh-main">
            {path && <p className="gh-path">{path}</p>}
            {h1}
            {subs.length > 0 && (
              <div className="gh-subs" role="group" aria-label="Subgroups">
                {subs.map((s) => (
                  <Tooltip label={`Open ${s.name}`} key={s.id}>
                    <button className="gh-chip" onClick={() => onSelectGroup(s.id)}>
                      {s.name} <em>{s.n}</em>
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}
          </div>
          <div className="gh-tally" role="status">
            <span key={mk} className="gh-count" aria-hidden>{motion === 'rise' ? <Odometer value={sum} from={play ? from : sum} /> : sum}</span>
            <span className="gh-cap" aria-hidden>{here ? `LINKS · ${own} HERE · ${sum - own} BELOW` : 'LINKS'}</span>
            <span className="sr-only">{here ? `${plural(sum, 'link')}, ${own} here, ${sum - own} below` : plural(sum, 'link')}</span>
          </div>
        </div>
        {acts}
      </div>
    )
  }

  if (variant === 'sign-band') {
    const Icon = group ? Folder : Search
    return (
      <div className={mh('')}>
        <div className="gh-band sign-band">
          <div className="gh-sign">
            <span className="fav picto gh-sq" aria-hidden><Glyph value={group?.icon ?? ''} size={26} strokeWidth={2} ground="var(--picto-bg)" fallback={<Icon size={26} strokeWidth={2} />} /></span>
            {subs.length > 0 ? <SignTitle key={mk} title={title} typed={typed} /> : h1}
            {subs.length > 0 && (
              <div className="gh-chs" role="group" aria-label="Subgroups">
                {subs.map((s) => (
                  <Tooltip label={`Open ${s.name}`} key={s.id}>
                    <button className="gh-ch" onClick={() => onSelectGroup(s.id)}>
                      {s.name} <span>{s.n}</span>
                      <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}
          </div>
          <p className="gh-meta" role="status">
            {typed ? <><Ticker key={mk} value={sum} from={from} /> {sum === 1 ? 'link' : 'links'}</> : plural(sum, 'link')}
            {subs.length > 0 && ` · ${subgroups} in this group`}
          </p>
        </div>
        {acts}
      </div>
    )
  }

  if (variant === 'header-plane') {
    return (
      <div className={mh('')}>
        <div className="gh-plane">
          {h1}
          <div className="gh-tally" role="status">
            <GridNumeral key={mk} value={sum} />
            <p className="gh-note">
              <span>{here ? 'links in this group' : 'matching links'}</span>
              {subs.length > 0 && <span>{subgroups}</span>}
            </p>
          </div>
        </div>
        {acts}
      </div>
    )
  }

  return (
    <div className={mh(' gh-plain')}>
      {h1}
      <span className="n" role="status">
        {flap ? <><span key={mk} className="flap-n"><FlapCount value={n} from={from} /></span>{n === 1 ? ' link' : ' links'}</> : plural(n, 'link')}
      </span>
      {acts}
    </div>
  )
}
