import { useEffect, useState, type ReactNode } from 'react'
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, closestCenter, pointerWithin, useSensor, useSensors,
  type Announcements, type CollisionDetection, type UniqueIdentifier,
} from '@dnd-kit/core'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { useLibrary } from '../store/library'
import { findGroup, findLink, moveGroup, moveLink, parentOf } from '../model/tree'
import type { Id } from '../model/types'
import { toast } from './kit/toast'
import { bulk } from './selection/bulk'
import { useSelection } from './selection/store'
import { readOnlyWhy } from './useExternalDrop'

let dragActive = false
/** True while a drag is in progress: global shortcuts stay quiet. */
export const isDragging = () => dragActive

/** Drag ids: links use their own id, nav groups `group:<id>`. */
export const GROUP = 'group:'
const isGroup = (id: UniqueIdentifier) => String(id).startsWith(GROUP)
const bare = (id: UniqueIdentifier) => String(id).replace(GROUP, '')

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
  return !isGroup(id) && ids.size > 1 && ids.has(String(id)) ? [...ids] : null
}

type End = { active: { id: UniqueIdentifier }; over: { id: UniqueIdentifier } | null }

/** Link on group: move to its end. Link on link: take its place. Group on sibling: reorder; else nest. */
export function onDragEnd({ active, over }: End) {
  if (!over || active.id === over.id) return
  if (useLibrary.getState().readOnly) return void toast(readOnlyWhy())
  const c = useLibrary.getState().collection
  const id = bare(active.id)
  const target = bare(over.id)
  const many = carried(active.id)
  if (isGroup(over.id)) {
    if (!isGroup(active.id)) return many ? bulk.move(many, target) : moveItem(id, target)
    const parent = parentOf(c, target)
    if (parentOf(c, id)?.id !== parent?.id) return moveItem(id, target)
    return moveItem(id, parent?.id ?? null, (parent ? parent.groups : c.groups).findIndex((g) => g.id === target))
  }
  const f = !isGroup(active.id) && findLink(c, target)
  if (!f) return
  // a selection dropped on a link in another group joins that group; within one group only the dragged link reorders
  if (many && findLink(c, id)?.group.id !== f.group.id) return bulk.move(many, f.group.id)
  moveItem(id, f.group.id, f.group.links.indexOf(f.link))
}

function nameOf(id: UniqueIdentifier) {
  const c = useLibrary.getState().collection
  return isGroup(id) ? `group ${findGroup(c, bare(id))?.name}` : (findLink(c, String(id))?.link.title ?? '')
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

// Groups only land on groups; the pointer wins. A missed pointer snaps to the nearest row (never a faraway group); keyboard drags use the nearest target.
const collide: CollisionDetection = (args) => {
  const a = isGroup(args.active.id) ? { ...args, droppableContainers: args.droppableContainers.filter((d) => isGroup(d.id)) } : args
  const hit = pointerWithin(a)
  if (hit.length) return hit
  if (!args.pointerCoordinates || isGroup(args.active.id)) return closestCenter(a)
  return closestCenter({ ...a, droppableContainers: a.droppableContainers.filter((d) => !isGroup(d.id)) })
}

const keyboardCodes = { start: ['Space'], cancel: ['Escape'], end: ['Space', 'Enter'] }

/** Shared drag context for the nav tree and the link list. Touch uses long-press Move to instead. */
export function DndShell({ children }: { children: ReactNode }) {
  const [active, setActive] = useState<UniqueIdentifier | null>(null)
  const n = useSelection((s) => (active !== null && s.ids.size > 1 && s.ids.has(String(active)) ? s.ids.size : 0))
  // never leave shortcuts dead if the shell unmounts mid-drag
  useEffect(() => () => {
    dragActive = false
  }, [])
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates, keyboardCodes }),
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
        setActive(null)
      }}
      onDragEnd={(e) => {
        dragActive = false
        setActive(null)
        onDragEnd(e)
      }}
    >
      {children}
      <DragOverlay dropAnimation={null}>{active !== null && <div className="drag-chip">{nameOf(active)}{n > 1 && <b className="drag-count" aria-label={`${n} links`}>{n}</b>}</div>}</DragOverlay>
    </DndContext>
  )
}
