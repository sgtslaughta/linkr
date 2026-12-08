import { useEffect, useState, type ReactNode } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, closestCenter, pointerWithin, useSensor, useSensors,
  type Announcements, type CollisionDetection, type KeyboardCoordinateGetter, type Modifier, type UniqueIdentifier,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { getEventCoordinates } from '@dnd-kit/utilities'
import { useLibrary } from '../store/library'
import { collectLinks, findGroup, findLink, moveGroup, moveLink, parentOf } from '../model/tree'
import type { Id } from '../model/types'
import { SORT_LABELS } from '../model/sort'
import { toast } from './kit/toast'
import { bulk } from './selection/bulk'
import { shown, useSelection } from './selection/store'
import { plural } from '../text/plural'
import { readOnlyWhy } from './useExternalDrop'
import { endDragOpens } from './views/startSections'

let dragActive = false
/** True while a drag is in progress: global shortcuts stay quiet. */
export const isDragging = () => dragActive

let endedAt = 0
/** A drag ended a moment ago: the click that may follow the drop is not a click. */
export const justDragged = () => Date.now() - endedAt < 250

/**
 * Drag ids: links use their own id, nav groups `group:<id>`. A view showing the same link or group again
 * (Start columns, Columns view) adds `@<view>`, keeping dnd-kit ids unique; drops read the bare id
 * (imports rename ids with '@'). A Start column lists its group's subgroups too (`@start`), except a
 * group's own-links column (`@in`).
 */
export const GROUP = 'group:'
export type Copy = 'start' | 'in' | 'miller' | 'pin'
export const copyId = (id: string, where: Copy) => `${id}@${where}`
const COPY = /@(start|in|miller|pin)$/
/** Start's Pinned links column: a virtual list with no order of its own, so a drop there changes nothing. */
export const PINNED = 'pinned@start'
const isGroup = (id: UniqueIdentifier) => String(id).startsWith(GROUP)
const bare = (id: UniqueIdentifier) => String(id).replace(GROUP, '').replace(COPY, '')

/** Move a link or group into `to` (null = top level) at `index` (default: the end). One undo step. */
export function moveItem(id: Id, to: Id | null, index?: number) {
  try {
    useLibrary.getState().edit((d) => {
      const dest = to === null ? null : findGroup(d, to)
      if (findGroup(d, id)) moveGroup(d, id, to, index ?? (dest ? dest.groups : d.groups).length)
      else if (dest) moveLink(d, id, dest.id, index ?? dest.links.length)
    })
  } catch (e) {
    toast.error(e instanceof Error ? e.message : String(e))
  }
}

/** The selection a drag of `id` carries: the whole multi-selection when `id` is in it, else just the one item. */
export function carried(id: UniqueIdentifier): Id[] | null {
  const { ids } = useSelection.getState()
  return !isGroup(id) && ids.size > 1 && ids.has(bare(id)) ? [...ids] : null
}

/** A selection dropped on a link: it lands as a block at that link's place, in visible order. One undo, one toast. */
function reorderBlock(ids: Id[], dragged: Id, over: Id, to: Id) {
  if (ids.includes(over)) return
  const at = (x: Id) => (shown.order.includes(x) ? shown.order.indexOf(x) : Infinity)
  const ordered = [...ids].sort((x, y) => at(x) - at(y))
  let n = 0
  useLibrary.getState().edit((d) => {
    const group = findGroup(d, to)
    if (!group) return
    const from = group.links.findIndex((l) => l.id === dragged)
    const was = group.links.findIndex((l) => l.id === over)
    const picked = ordered.flatMap((x) => findLink(d, x)?.link ?? [])
    n = picked.length
    for (const l of picked) {
      const home = findLink(d, l.id)!.group
      home.links.splice(home.links.indexOf(l), 1)
    }
    // dragged from above: it lands after the link it was dropped on, like a single reorder
    const index = group.links.findIndex((l) => l.id === over) + (from >= 0 && from < was ? 1 : 0)
    group.links.splice(index, 0, ...picked)
  })
  if (n) toast(`Moved ${plural(n, 'link')}`, { label: 'Undo', run: () => useLibrary.getState().undo() })
}

type End = { active: { id: UniqueIdentifier }; over: { id: UniqueIdentifier } | null }

/** Link on group: move to its end. Link on link: take its place. Group on sibling: reorder; else nest. */
export function onDragEnd({ active, over }: End) {
  if (!over || bare(active.id) === bare(over.id)) return
  if (useLibrary.getState().readOnly) return void toast(readOnlyWhy())
  if (over.id === PINNED) return void toast('Pinned links follow their groups’ order. Unpin or move the link in its group.')
  const c = useLibrary.getState().collection
  const id = bare(active.id)
  const target = bare(over.id)
  const many = carried(active.id)
  if (isGroup(over.id)) {
    if (!isGroup(active.id)) {
      // a Start column shows its subgroups' links: dropped back on it, they are already there
      const under = String(over.id).endsWith('@start') ? findGroup(c, target) : undefined
      const here = (x: Id) => (under ? collectLinks(under, true).some((l) => l.id === x) : findLink(c, x)?.group.id === target)
      if (many ? many.every(here) : here(id)) return void toast(`Already in ${findGroup(c, target)?.name ?? 'that group'}`)
      return many ? bulk.move(many, target) : moveItem(id, target)
    }
    const parent = parentOf(c, target)
    if (parentOf(c, id)?.id !== parent?.id) return moveItem(id, target)
    return moveItem(id, parent?.id ?? null, (parent ? parent.groups : c.groups).findIndex((g) => g.id === target))
  }
  const f = !isGroup(active.id) && findLink(c, target)
  if (!f) return
  // a sorted group has no order of its own to change: dropping on a sibling would only shuffle the file
  const here = (x: Id) => findLink(c, x)?.group.id === f.group.id
  if ((f.group.sort ?? 'manual') !== 'manual' && (many ? many.every(here) : here(id))) return void toast(`Sorted by ${SORT_LABELS[f.group.sort!]}: switch the group to Manual to reorder`)
  if (many) return reorderBlock(many, id, target, f.group.id)
  moveItem(id, f.group.id, f.group.links.indexOf(f.link))
}

function nameOf(id: UniqueIdentifier) {
  const c = useLibrary.getState().collection
  if (id === PINNED) return 'Pinned links'
  return isGroup(id) ? `group ${findGroup(c, bare(id))?.name}` : (findLink(c, bare(id))?.link.title ?? '')
}

const announcements: Announcements = {
  onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
  onDragOver: ({ active, over }) => over ? `${nameOf(active.id)} is over ${nameOf(over.id)}.` : `${nameOf(active.id)} is not over a drop target.`,
  onDragEnd: ({ active, over }) => over ? `${nameOf(active.id)} was dropped on ${nameOf(over.id)}.` : `${nameOf(active.id)} was dropped. Nothing moved.`,
  onDragCancel: ({ active }) => `Moving ${nameOf(active.id)} was cancelled.`,
}
const screenReaderInstructions = {
  draggable: 'Press Space to pick up. Arrow keys move, Space drops, Escape cancels. Or press m for Move to.',
}

/**
 * Groups only land on groups; the pointer wins. A pointer between rows or cards snaps to the nearest one;
 * a pointer outside the list (nav whitespace, off the page) hits nothing, so the drop cancels.
 * Keyboard drags use the nearest target.
 */
export const collide: CollisionDetection = (args) => {
  const g = isGroup(args.active.id)
  const a = g ? { ...args, droppableContainers: args.droppableContainers.filter((d) => isGroup(d.id)) } : args
  const hit = pointerWithin(a)
  if (hit.length) return hit
  const p = args.pointerCoordinates
  if (!p) {
    // keyboard: sortable coordinates put the dragged rect's corner on the chosen target's corner
    const cr = args.collisionRect
    const at = pointerWithin({ ...a, pointerCoordinates: { x: cr.left + 1, y: cr.top + 1 } })
    return at.length ? at : closestCenter(a)
  }
  const pool = args.droppableContainers.filter((d) => isGroup(d.id) === g)
  const rects = pool.flatMap((d) => args.droppableRects.get(d.id) ?? [])
  if (!rects.length) return []
  const top = Math.min(...rects.map((r) => r.top))
  const bottom = Math.max(...rects.map((r) => r.bottom))
  const left = Math.min(...rects.map((r) => r.left))
  const right = Math.max(...rects.map((r) => r.right))
  const inside = p.x >= left && p.x <= right && p.y >= top && p.y <= bottom
  return inside ? closestCenter({ ...args, droppableContainers: pool }) : []
}

/**
 * Keyboard moves: arrows walk the sibling rows or cards; groups are only reached with ArrowLeft
 * (or when no row can take the drop, e.g. a sorted table).
 */
export const coordinates: KeyboardCoordinateGetter = (event, args) => {
  const { active, context } = args
  if (active && !isGroup(active) && event.code !== 'ArrowLeft' && context.droppableContainers) {
    const all = context.droppableContainers
    // only what sortableKeyboardCoordinates reads of the map
    const rows = { getEnabled: () => all.getEnabled().filter((d) => !isGroup(d.id)), get: (id: UniqueIdentifier) => all.get(id) } as unknown as typeof all
    if (rows.getEnabled().length) return sortableKeyboardCoordinates(event, { ...args, context: { ...context, droppableContainers: rows } })
  }
  return sortableKeyboardCoordinates(event, args)
}

/**
 * The chip follows the pointer, just below-right of it. dnd-kit starts the overlay on the grabbed item's
 * corner: a wide table row grabbed on the right left it hundreds of px behind, off screen over the nav.
 * Keyboard drags keep dnd-kit's placement.
 */
export const chipAtCursor: Modifier = ({ activatorEvent, draggingNodeRect, transform }) => {
  const p = activatorEvent && getEventCoordinates(activatorEvent)
  if (!p || !draggingNodeRect || activatorEvent instanceof KeyboardEvent) return transform
  return { ...transform, x: transform.x + p.x - draggingNodeRect.left + 12, y: transform.y + p.y - draggingNodeRect.top + 12 }
}

const keyboardCodes = { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] }

/** Shared drag context for the nav tree and the link list. Touch uses long-press Move to instead. */
export function DndShell({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<UniqueIdentifier | null>(null)
  const n = useSelection((s) => (active !== null && !isGroup(active) && s.ids.size > 1 && s.ids.has(bare(active)) ? s.ids.size : 0))
  // never leave shortcuts dead if the shell unmounts mid-drag
  useEffect(() => () => {
    dragActive = false
  }, [])
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: coordinates, keyboardCodes }),
  )
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collide}
      accessibility={{ announcements, screenReaderInstructions }}
      onDragStart={(e) => {
        dragActive = true
        setActive(e.active.id)
      }}
      onDragCancel={() => {
        dragActive = false
        endedAt = Date.now()
        setActive(null)
        endDragOpens() // sections a drag opened shut again (the user's own toggles are kept)
      }}
      onDragEnd={(e) => {
        dragActive = false
        endedAt = Date.now()
        setActive(null)
        endDragOpens() // sections a drag opened shut again (the user's own toggles are kept)
        onDragEnd(e)
      }}
    >
      {children}
      <DragOverlay dropAnimation={null} modifiers={[chipAtCursor]}>{active !== null && <div className="drag-chip">{nameOf(active)}{n > 1 && <b className="drag-count" aria-label={plural(n, 'link')}>{n}</b>}</div>}</DragOverlay>
    </DndContext>
  )
}
