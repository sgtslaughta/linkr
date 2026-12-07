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
