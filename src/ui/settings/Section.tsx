import type { ReactNode } from 'react'
import { useLibrary } from '../../store/library'
import { readOnlyWhy } from '../useExternalDrop'

/** Why collection settings can't be changed, or '' when they can. */
export function useLockedWhy(): string {
  const readOnly = useLibrary((s) => s.readOnly)
  return readOnly ? readOnlyWhy() : ''
}

export function Section({ title, id, why, children }: { title: string; id: string; why?: string; children: ReactNode }) {
  return (
    <section className="st-sec" aria-labelledby={id}>
      <h3 id={id}>{title}</h3>
      {why && <p className="st-note">{why}</p>}
      {children}
    </section>
  )
}
