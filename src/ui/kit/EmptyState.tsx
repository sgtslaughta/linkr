import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  helper: ReactNode
  children?: ReactNode
  /** Heading level, to fit the surrounding outline. Default 2. */
  level?: 2 | 3 | 4
}

/** Placeholder for an empty list, view or dialog: what is missing and how to fill it. */
export function EmptyState({ title, helper, children, level = 2 }: EmptyStateProps) {
  const H = `h${level}` as const
  return (
    <div className="empty-state">
      <H className="empty-state-t">{title}</H>
      <p>{helper}</p>
      {children && <div className="empty-state-a">{children}</div>}
    </div>
  )
}
