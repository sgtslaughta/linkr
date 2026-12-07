import { useMemo, type CSSProperties, type ReactNode } from 'react'
import { ArrowLeft, ArrowRight, ExternalLink, Folder, Library, Palette, Plus, Search, Shapes } from 'lucide-react'
import { Glyph } from '../../icons/Glyph'
import { collectLinks, groupPaths } from '../../model/tree'
import type { Group, Id, Link } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { useLibrary } from '../../store/library'
import { useSlots } from '../../theme/useTheme'
import { plural } from '../../text/plural'
import { countLine, formatCount, groupCounts } from '../../text/count'
import { normalizeGroupTheme } from '../../theme/groupOverride'
import { FlapCount, FlapText } from './Flap'
import { GridNumeral } from './GridNumeral'
import { Odometer, Ticker, Typed, charCount, motionKey, useTitleMotion } from './TitleMotion'
import { Tip } from '../tooltip/Tip'
import { Tooltip } from '../tooltip/Tooltip'
import { LOCKED, useLocked } from '../readOnly'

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
  /** what the header counts: a group, search results (and smart collections), or the whole library */
  kind?: 'group' | 'search' | 'library'
  /** a lens (By domain, Flat…) lists the subgroups' links too: count what is shown, no subgroup split */
  lensed?: boolean
  /** opens the group's own look (edit group); the "Custom look" chip shows when the group has one */
  onEditLook?: () => void
  /** the library is still arriving: the themed header with a placeholder count, so nothing jumps when it lands (P3-044) */
  loading?: boolean
}

const LOADING = 'Loading links…'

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
            Back to library
          </button>
        </Tooltip>
      )}
      {/* the tip opens below: above, it covers the heading (CN) */}
      {openCount > 0 && (
        <Tip id="openAll" label={openTitle} side="bottom">
          <button className="btn pri" onClick={onOpenAll}>
            <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
            Open all {formatCount(openCount)}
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

export function GroupHeader({ group, title, links, total = links.length, shown, openCount, openTitle, onOpenAll, onAdd, onAutoGroup, onSelectGroup, onHome, tools, kind = group ? 'group' : 'search', lensed = false, onEditLook, loading = false }: Props) {
  const variant = useSlots().header
  const locked = useLocked() // a locked library has no count to show: never "0 links" (T4)
  const hold = locked ? LOCKED : loading ? LOADING : null // no count to show yet
  const groups = useLibrary((s) => s.collection.groups)
  const path = useMemo(() => (group ? `Library / ${groupPaths(groups).get(group.id) ?? group.name}` : null), [groups, group])
  const all = useMemo(() => (group ? collectLinks(group, true) : null), [group])
  // under a lens the list already holds the subgroups' links: no chips, no split
  const subs = useMemo(() => (lensed ? [] : (group?.groups ?? []).map((g) => ({ id: g.id, name: g.name, ...groupCounts(g) }))), [group, lensed])
  const custom = useMemo(() => !!group && Object.keys(normalizeGroupTheme(group.theme).theme).length > 0, [group])
  // every header counts the same number: the links listed here (a group's own links, not its subgroups')
  const n = shown ?? total
  const counts = useMemo(() => (group ? groupCounts(group) : null), [group])
  const below = shown === undefined && counts && !lensed ? counts.total - links.length : 0
  const safe = (all ?? links).filter((l) => isSafeUrl(l.url)).length
  const mk = motionKey(group?.id ?? null, title)
  const { motion, play, from } = useTitleMotion(mk, n)
  const mh = (cls: string) => `mh gh${cls}${play ? ' tm-play' : ''}`
  const acts = (
    <Actions
      title={title}
      onHome={onHome}
      openCount={openCount ?? safe}
      openTitle={openTitle ?? (below > 0 ? `Open all ${plural(safe, 'link')} (including subgroups) in tabs` : undefined)}
      onOpenAll={onOpenAll}
      onAdd={onAdd}
      onAutoGroup={onAutoGroup}
      tools={tools}
    />
  )
  const look = custom && (
    <Tooltip label={`${title} has its own look${onEditLook ? '. Select to change it' : ''}`}>
      {onEditLook ? (
        <button type="button" className="gh-look" onClick={onEditLook}><Palette size={14} strokeWidth={1.5} aria-hidden />Custom look</button>
      ) : (
        <span className="gh-look" tabIndex={0}><Palette size={14} strokeWidth={1.5} aria-hidden />Custom look</span>
      )}
    </Tooltip>
  )
  // R1 wording (P2-009): "10 links here · 5 in subgroups"; under a lens, which counts them all, "15 links · 10 here · 5 in subgroups"
  const split = below > 0
    ? ` here · ${formatCount(below)} in subgroups`
    : lensed && counts && shown === undefined && counts.total > counts.direct
      ? ` · ${formatCount(counts.direct)} here · ${formatCount(counts.total - counts.direct)} in subgroups`
      : ''
  const root = (cls: string, children: ReactNode) => <div className={mh(cls)} data-kind={kind}>{children}</div>
  const typed = motion === 'type'
  const flap = motion === 'flap' && play // the board is drawn only while it plays: the text alone otherwise
  const heading = flap
    ? <h1 key={mk} id="list-title" className="gh-h1 flap-h" title={title}><FlapText text={title} /></h1>
    : typed
    ? <h1 key={mk} id="list-title" className="gh-h1" title={title} style={{ '--n': charCount(title) } as CSSProperties}><Typed text={title} end /></h1>
    : <h1 key={mk} id="list-title" className="gh-h1" title={title}>{title}</h1>
  // 'stamp' draws its marker rule on a wrapper: the title's own box clips (line clamp, the wipe)
  const h1 = motion === 'stamp' ? <div key={mk} className="tm-hw">{heading}</div> : heading

  if (variant === 'monumental-count') {
    return root(' gh-mono', <>
        <div className="gh-top">
          <div className="gh-main">
            {path && <p className="gh-path">{path}</p>}
            {h1}
            {look}
            {subs.length > 0 && (
              <div className="gh-subs" role="group" aria-label="Subgroups">
                {subs.map((s) => (
                  <Tooltip label={`Open ${s.name}: ${countLine(s)}`} key={s.id}>
                    <button className="gh-chip" onClick={() => onSelectGroup(s.id)}>
                      {s.name} <em>{formatCount(s.direct)}</em>
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}
          </div>
          <div className="gh-tally" role="status">
            {hold ? <>{loading && <span className="gh-count" aria-hidden>–</span>}<span className="gh-cap">{hold}</span></> : <>
            <span key={mk} className="gh-count" aria-hidden style={{ '--gh-chars': formatCount(n).length } as CSSProperties}>{motion === 'rise' && n < 1000 ? <Odometer value={n} from={play ? from : n} /> : formatCount(n)}</span>
            <span className="gh-cap" aria-hidden>{`${n === 1 ? 'LINK' : 'LINKS'}${split.toUpperCase()}`}</span>
            <span className="sr-only">{plural(n, 'link') + split}</span>
            </>}
          </div>
        </div>
        {acts}
      </>)
  }

  if (variant === 'sign-band') {
    // the library root is the library (the top bar's Library icon), never a magnifier: that reads as search (P2-013)
    const Icon = group ? Folder : kind === 'library' ? Library : Search
    return root('', <>
        <div className="gh-band sign-band">
          <div className="gh-sign">
            <span className="fav picto gh-sq" aria-hidden><Glyph value={group?.icon ?? ''} size={26} strokeWidth={2} ground="var(--picto-bg)" fallback={<Icon size={26} strokeWidth={2} />} /></span>
            {subs.length > 0 ? <SignTitle key={mk} title={title} typed={typed} /> : h1}
            {subs.length > 0 && (
              <div className="gh-chs" role="group" aria-label="Subgroups">
                {subs.map((s) => (
                  <Tooltip label={`Open ${s.name}: ${countLine(s)}`} key={s.id}>
                    <button className="gh-ch" onClick={() => onSelectGroup(s.id)}>
                      {s.name} <span>{formatCount(s.direct)}</span>
                      <ArrowRight size={20} strokeWidth={2.25} aria-hidden />
                    </button>
                  </Tooltip>
                ))}
              </div>
            )}
          </div>
          <p className="gh-meta" role="status">
            {hold ?? <>{typed ? <><Ticker key={mk} value={n} from={from} /> {n === 1 ? 'link' : 'links'}</> : plural(n, 'link')}
            {split}</>}
          </p>
          {look}
        </div>
        {acts}
      </>)
  }

  if (variant === 'header-plane') {
    const noun = n === 1 ? 'link' : 'links'
    return root('', <>
        <div className="gh-plane">
          {h1}
          {look}
          <div className="gh-tally" role="status">
            {hold ? <p className="gh-note"><span>{hold}</span></p> : <>
            <GridNumeral key={mk} value={n} />
            <p className="gh-note">
              <span>{kind === 'group' ? `${noun} in this group` : kind === 'library' ? `${noun} in this library` : `matching ${noun}`}</span>
              {below > 0 ? <span>{formatCount(below)} in subgroups</span> : split && <span>{split.slice(3)}</span>}
            </p>
            </>}
          </div>
        </div>
        {acts}
      </>)
  }

  return root(' gh-plain', <>
      {h1}
      <span className="n" role="status">
        {hold ?? <>{flap ? <><span key={mk} className="flap-n"><FlapCount value={n} from={from} /></span>{n === 1 ? ' link' : ' links'}</> : plural(n, 'link')}
        {split}</>}
      </span>
      {look}
      {acts}
    </>)
}
