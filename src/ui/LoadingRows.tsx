import { useSources } from '../storage/connect'
import { useLibrary } from '../store/library'

const ROWS = Array.from({ length: 8 }, (_, i) => i)

/** Stand-in for the list while a library with no copy on this device is first read. Still under reduced motion. */
export function LoadingRows({ quiet = false }: { quiet?: boolean }) {
  return (
    <div className="skel" aria-busy="true" role={quiet ? undefined : 'status'}>
      {!quiet && <span className="sr-only">Loading your library…</span>}
      {ROWS.map((i) => (
        <div key={i} className="skel-row" aria-hidden>
          <i />
          <i style={{ width: `${48 + ((i * 17) % 37)}%` }} />
        </div>
      ))}
    </div>
  )
}

/** A chosen source is opening while the demo is still in the store: show skeletons, never the demo as if it were the library. */
export function useOpening(): boolean {
  const pending = useSources((s) => s.sample && !!s.activeId)
  const idle = useLibrary((s) => s.status === 'idle')
  return pending && idle
}
