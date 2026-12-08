import { useEffect, useRef, useState } from 'react'
import { useLibrary, type SaveStatus } from '../store/library'
import { useSources } from '../storage/connect'
import { grantFileAccess, hasUnsaved, needsFileAccess, savesOnRequest } from '../storage/sync'
import { toast, useToasts, type ToastAction } from './kit/toast'
import { useModalStack } from './kit/modalStack'

/** Edits unsaved this long get a warning even when a save is on its way. */
export const LATE_MS = 10_000
/** After a save action that changes nothing, the warning returns this soon. */
const HOLD_MS = 3_000

interface Plan {
  reason: string
  /** Shown without waiting: no save is about to happen on its own. */
  now: boolean
  label?: string
  /** 'save' runs from the click (file access and downloads need its user activation); 'status' opens the dialog. */
  go?: 'save' | 'status'
}

function plan(status: SaveStatus, name: string, allow: boolean, download: boolean): Plan {
  if (allow) return { reason: `Linkr needs your OK to save to ${name}`, now: true, label: 'Allow saving', go: 'save' }
  if (status === 'conflict') return { reason: 'Conflicts need your choice', now: true, label: 'Resolve', go: 'status' }
  if (status === 'error') return { reason: `Couldn't save to ${name}`, now: true, label: 'Try again', go: 'save' }
  if (status === 'offline') return { reason: 'Offline, will retry', now: true, label: 'Try again', go: 'save' }
  if (download) return { reason: `${name} saves only when you download it`, now: true, label: 'Download', go: 'save' }
  if (status === 'saving') return { reason: `Still saving to ${name}`, now: false }
  return { reason: `Not saved to ${name} yet`, now: false, label: 'Save now', go: 'save' }
}

/**
 * One persistent "Unsaved changes" toast, never stacked. Shown at once when nothing will save on its own
 * (error, offline, conflict, needs permission, download-only), else after LATE_MS unsaved.
 * Dismissing hides it until the next edit; saving removes it. Renders nothing itself.
 */
export function UnsavedToast({ onStatus }: { onStatus(s: SaveStatus): void }) {
  const rev = useLibrary((s) => s.rev)
  const status = useLibrary((s) => s.status)
  const readOnly = useLibrary((s) => s.readOnly)
  const name = useSources((s) => s.sources.find((x) => x.id === s.activeId)?.name)
  // the Banner already says it, with Try again (P2-021): one message, never a toast over it (same test as Banner.tsx)
  const ready = useSources((s) => s.ready)
  const sample = useSources((s) => s.sample)
  const openFailed = useLibrary((s) => s.openFailed)
  // ...unless a modal is open: the toast shows inside it, and the banner is behind the backdrop
  const modalOpen = useModalStack((s) => s.stack.length > 0)
  const bannerUp = ready && (status === 'error' || status === 'offline') && !openFailed && !sample && !modalOpen
  // not reactive on its own: every change of it comes with a rev or status change
  const unsaved = !readOnly && !!name && hasUnsaved()
  const [late, setLate] = useState(false)
  const [dismissed, setDismissed] = useState(-1)
  // Closed by its own action: stays away while that works, and comes back if nothing was fixed.
  const [held, setHeld] = useState(false)
  // Bumped by an action: the 10 s clock starts over, so a save it starts doesn't flash a "Still saving" toast.
  const [round, setRound] = useState(0)
  const hold = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const id = useRef<number | null>(null)
  const acted = useRef(false)
  const go = useRef(onStatus)
  useEffect(() => {
    go.current = onStatus
  })

  useEffect(() => {
    if (!unsaved) return
    const t = setTimeout(() => setLate(true), LATE_MS)
    return () => (clearTimeout(t), setLate(false))
  }, [unsaved, round])

  useEffect(() => {
    const free = () => (clearTimeout(hold.current), setHeld(false))
    const offLib = useLibrary.subscribe((s, p) => (s.status !== p.status || s.statusMessage !== p.statusMessage || s.rev !== p.rev) && free())
    const offModal = useModalStack.subscribe((s, p) => p.stack.length > 0 && s.stack.length === 0 && free()) // its dialog closed
    return () => (offLib(), offModal(), clearTimeout(hold.current))
  }, [])

  // The user closed it (X, Esc, swipe): quiet until the next edit. An action click also closes it, but is not a dismissal.
  useEffect(
    () =>
      useToasts.subscribe((s) => {
        if (id.current == null || s.items.some((t) => t.id === id.current)) return
        id.current = null
        queueMicrotask(() => (acted.current ? (acted.current = false) : setDismissed(useLibrary.getState().rev)))
      }),
    [],
  )

  const p = unsaved ? plan(status, name!, needsFileAccess() && (status === 'error' || status === 'offline'), savesOnRequest()) : null
  const want = !!p && !bannerUp && (p.now || late) && dismissed !== rev && !held
  const text = p ? `Unsaved changes: ${p.reason}` : ''
  const label = p?.label
  const mode = p?.go

  useEffect(() => {
    if (want) {
      const action: ToastAction | undefined = label
        ? {
            label,
            title: mode === 'status' ? 'Open the dialog that fixes this' : 'Save now',
            run: () => {
              acted.current = true
              setHeld(true)
              setRound((n) => n + 1)
              clearTimeout(hold.current)
              if (mode === 'save') hold.current = setTimeout(() => setHeld(false), HOLD_MS) // e.g. access refused: no status change to wait for
              if (mode === 'status') go.current(useLibrary.getState().status)
              else void grantFileAccess()
            },
          }
        : undefined
      id.current = toast.persist(text, action, id.current ?? undefined)
    } else if (id.current != null) {
      const i = id.current
      id.current = null
      toast.dismiss(i)
    }
  }, [want, text, label, mode])

  useEffect(() => () => (id.current == null ? undefined : toast.dismiss(id.current)), [])
  return null
}
