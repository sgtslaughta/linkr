import { useCallback, useState } from 'react'
import { ExternalLink, FolderInput, GripVertical, Pin } from 'lucide-react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { Id, Link, Settings } from '../../model/types'
import { hostOf } from '../../model/url'
import { DATA_IMAGE_MAX, isSafePreview } from '../../model/iconUrl'
import type { CardField, Layout } from '../../theme/types'
import { LinkGlyph } from '../slots/LinkGlyph'
import { ShortName } from '../slots/ShortName'
import { TagDisplay, tagColor } from '../slots/TagDisplay'
import { linkType, typeName } from '../../model/linkType'
import { notesSnippet } from './cardText'
import type { Density } from './density'
import { launch, useRowPointer, type RowMenuAt } from './rowPointer'
import { TitleLink } from './TitleLink'
import { SelectBox, useSelected } from '../selection/SelectBox'
import { useLibrary } from '../../store/library'
import { readOnlyWhy } from '../useExternalDrop'
import { readOnlyGrip } from './grip'
import { Tooltip } from '../tooltip/Tooltip'
import { useSlots } from '../../theme/useTheme'
import { useTips } from '../bookmarkletTips'
import { plural } from '../../text/plural'

export type CardStyle = Layout['cardStyle']

/** Option id: `row-<id>`, or `row-b<bucket>-<id>` in a lens, where a link can show twice. */
export const optionId = (id: Id, bucket?: number) => (bucket === undefined ? `row-${id}` : `row-b${bucket}-${id}`)

/** The type cell: the type's name, detected from the host when unset; '' when none. */
export const typeLabel = (l: Link, s: Settings) => {
  const t = linkType(l, s)
  return t ? typeName(t, s) : ''
}

/**
 * The media slot (a 2:1 banner when spacious, 4:1 comfortable, a left-edge band in compact; also the preview style): the preview when it is a data: raster within the cap,
 * on the link's own origin, or (the device setting, on by default) any http(s) URL; lazy, no
 * referrer. Every card keeps the slot (sizes stay consistent). With no usable preview, or when it fails, a placeholder: the link's icon on a tinted ground, drawn 100px and scaled by CSS to overfill the box.
 */
const usablePreview = (l: Link, remote: boolean) => (l.preview && isSafePreview(l.preview, l.url, remote, DATA_IMAGE_MAX) ? l.preview : null)

function Media({ l, iconSize, band }: { l: Link; iconSize: number; band?: boolean }) {
  const src = usablePreview(l, useTips((s) => s.remotePreviews))
  const [failed, setFailed] = useState<string | null>(null)
  return (
    <div className={band ? 'tile-media tile-band' : 'tile-media'}>
      {src && failed !== src ? (
        <img className="tile-preview" src={src} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(src)} />
      ) : (
        <span className="tile-ph" aria-hidden="true"><LinkGlyph link={l} size={iconSize} /></span>
      )}
    </div>
  )
}

/** Compact cards show tags as colour dots; the names stay in the accessible name and the tooltip. */
function TagDots({ tags, settings }: { tags: string[]; settings: Settings }) {
  const name = `Tags: ${tags.join(', ')}`
  return (
    <span className="tile-dots" role="img" aria-label={name} title={name}>
      {tags.slice(0, 5).map((t) => <i key={t} style={{ background: tagColor(t, settings) }} />)}
    </span>
  )
}

/**
 * Tag names on a card. Grid themes (Index Grid, Construction Grid) have narrow fixed cells: the first tag, then
 * "+N" for the rest, as in the table (P2-001). Fluid themes show up to three; one that doesn't fit stays hidden.
 */
function TagNames({ tags, settings }: { tags: string[]; settings: Settings }) {
  const grid = useSlots().grid !== 'none'
  const shown = tags.slice(0, grid ? 1 : 3)
  const rest = grid ? tags.slice(1) : []
  return (
    <span className="tags">
      {shown.map((t) => <TagDisplay key={t} tag={t} settings={settings} />)}
      {rest.length > 0 && (
        <span className="tile-more" title={tags.join(', ')}>
          <span aria-hidden>+{rest.length}</span>
          <span className="sr-only">{`${plural(rest.length, 'more tag')}: ${rest.join(', ')}`}</span>
        </span>
      )}
    </span>
  )
}

const day = (iso: string) => iso.slice(0, 10)

export interface CardProps {
  l: Link
  settings: Settings
  selected: boolean
  style: CardStyle
  density: Density
  /** density fields, filtered by the theme's cardFields */
  has: (f: CardField) => boolean
  canDrag: boolean
  bucket?: number
  /** a lens bucket's label: rowgroup names are rarely read when focus enters one, so each row names its bucket */
  describedBy?: string
  /** a windowed list: this card's place among all (aria-rowindex of the grid's aria-rowcount) */
  pos?: { i: number; n: number }
  /** a windowed list measures its cards: joins this card to the grid's observer, returns how to leave it */
  measure?: (el: HTMLElement | null) => (() => void) | void
  onSelect(id: Id, bucket?: number): void
  onMenu?: RowMenuAt
  onMove?: (id: Id) => void
}

/**
 * One link as a card. A click on the body selects it; the title (a real link), Open, a double click or
 * Enter open it; Ctrl/Cmd+click, Shift+click, its checkbox or a touch long-press multi-select it;
 * right click or Shift+F10 show its menu. Themes skin the same anatomy:
 * header (icon, short name, pin, type) · title · domain · description · notes · dates · footer (tags, actions).
 */
export function Card({ l, settings, selected, style, density, has, canDrag, bucket, describedBy, pos, measure, onSelect, onMenu, onMove }: CardProps) {
  const id = optionId(l.id, bucket)
  const ro = useLibrary((s) => s.readOnly)
  // a lens can show a link twice: its sortable id must stay unique (drag is off there)
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({ id: bucket === undefined ? l.id : id, disabled: !canDrag || ro })
  const ref = useCallback(
    (el: HTMLDivElement | null) => {
      setNodeRef(el)
      const off = measure?.(el)
      return () => (setNodeRef(null), off?.()) // a returned cleanup replaces the null call
    },
    [setNodeRef, measure],
  )
  const select = () => onSelect(l.id, bucket)
  const rp = useRowPointer(l, select, onMenu)
  const sel = useSelected(l.id)
  const icon = style === 'icon'
  const ty = !icon && has('type') ? typeLabel(l, settings) : ''
  // media: a banner on top (spacious 2:1, comfortable 4:1), a narrow band down the left edge in compact; never in the icon style
  const media = !icon && (style === 'preview' || has('preview'))
  const band = media && density === 'compact'
  const notes = !icon && has('notes') ? notesSnippet(l.notes) : ''
  const tags = !icon && has('tags') && l.tags?.length ? l.tags : null
  const dates = !icon && (has('added') || has('updated'))
  return (
    <div
      ref={ref}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...listeners}
      {...rp.row}
      // both: dnd-kit's MouseSensor activates on mousedown (bubbled from the grip); the row's guards Shift+click text selection
      onMouseDown={(e) => (listeners?.onMouseDown?.(e), rp.row.onMouseDown(e))}
      id={id}
      role="row"
      aria-selected={sel.any ? sel.on : selected}
      aria-rowindex={pos && pos.i + 1}
      aria-describedby={describedBy}
      data-cur={sel.any && selected ? '' : undefined}
      className={`tile${band ? ' tile-has-band' : ''}${isDragging ? ' dragging' : ''}`}
    >
      {/* one cell holding the card: a row of a grid may hold links and buttons, an option may not (layout ignores it) */}
      <div role="gridcell" className="row-cell">
        {icon && <SelectBox l={l} on={sel.on} onCursor={select} className="sel-box tile-sel" />}
        {media && <Media l={l} iconSize={100} band={band} />}
        <div className="tile-h">
          {icon && <LinkGlyph link={l} size={32} />}
          {/* the checkbox takes the icon's place when it shows (hover, focus, any ticked), so the header never moves (P3-008) */}
          {!icon && (
            <span className="tile-ic">
              {has('icon') && <LinkGlyph link={l} size={density === 'compact' ? 20 : 24} />}
              <SelectBox l={l} on={sel.on} onCursor={select} className="sel-box tile-sel" />
            </span>
          )}
          {!icon && has('short') && l.short && <span className="tile-sh"><ShortName link={l} /></span>}
          {!icon && has('pinned') && l.pinned && (
            <span className="tile-pin" role="img" aria-label="Pinned" title="Pinned">
              <Pin size={14} strokeWidth={1.75} aria-hidden />
            </span>
          )}
          {ty && <em className="tile-ty">{ty}</em>}
        </div>
        <TitleLink link={l} className="tile-t" handlers={rp.title} />
        {!icon && has('domain') && <small className="tile-dom">{hostOf(l.url)}</small>}
        {/* the inner span clamps: on grid rows it takes the room the row leaves, in whole lines (tiles.css) */}
        {!icon && has('desc') && l.desc && <p className="tile-desc"><span>{l.desc}</span></p>}
        {notes && <p className="tile-notes">{notes}</p>}
        {dates && (
          <p className="tile-dates">
            {has('added') && <small>Added <time dateTime={day(l.added)}>{day(l.added)}</time></small>}
            {has('updated') && <small>Updated <time dateTime={day(l.updated)}>{day(l.updated)}</time></small>}
          </p>
        )}
        <div className="tile-f">
          {tags && (density === 'compact' ? <TagDots tags={tags} settings={settings} /> : (
            <TagNames tags={tags} settings={settings} />
          ))}
          <span className="tile-acts">
            {canDrag && (
              <Tooltip label={ro ? readOnlyWhy() : 'Drag to reorder or move; Space picks up with the keyboard'}>
                <button
                  ref={setActivatorNodeRef}
                  {...attributes}
                  {...(ro ? readOnlyGrip : {})}
                  tabIndex={selected ? 0 : -1}
                  className="btn icon grip"
                  aria-label={`Drag ${l.title}`}
                  onClick={(e) => (e.stopPropagation(), select())}
                >
                  <GripVertical size={16} strokeWidth={1.5} aria-hidden />
                </button>
              </Tooltip>
            )}
            {onMove && (
              <Tooltip label="Move to another group (m)">
                <button className="btn icon row-move" tabIndex={selected ? 0 : -1} aria-label={`Move ${l.title} to…`} onClick={(e) => (e.stopPropagation(), onMove(l.id))}>
                  <FolderInput size={16} strokeWidth={1.5} aria-hidden />
                </button>
              </Tooltip>
            )}
            <Tooltip label={`Open ${l.title} in a new tab`}>
              <button className="btn icon row-open" tabIndex={selected ? 0 : -1} aria-label={`Open ${l.title}`} {...launch(l.url)}>
                <ExternalLink size={16} strokeWidth={1.5} aria-hidden />
              </button>
            </Tooltip>
          </span>
        </div>
      </div>
    </div>
  )
}
