import type { ReactNode } from 'react'

/** Placeholder for an empty list, view or dialog: what is missing and how to fill it. */
export function EmptyState({ title, helper, children }: { title: string; helper: string; children?: ReactNode }) {
  return (
    <div className="empty-state">
      <h2>{title}</h2>
      <p>{helper}</p>
      {children && <div className="empty-state-a">{children}</div>}
    </div>
  )
}
