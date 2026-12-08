import type { ReactNode } from 'react'
import { useLibrary } from '../../store/library'
import { HelpLink } from '../help/HelpLink'
import { readOnlyWhy } from '../useExternalDrop'

/** Why collection settings can't be changed, or '' when they can. */
export function useLockedWhy(): string {
  const readOnly = useLibrary((s) => s.readOnly)
  return readOnly ? readOnlyWhy() : ''
}

/** `help` is the topic its "?" opens. */
export function Section({ title, id, why, help, children }: { title: string; id: string; why?: string; help?: string; children: ReactNode }) {
  return (
    <section className="st-sec" aria-labelledby={id}>
      <div className="st-h">
        <h3 id={id}>{title}</h3>
        {help && <HelpLink topic={help} />}
      </div>
      {why && <p id={`${id}-why`} className="st-note">{why}</p>}
      {children}
    </section>
  )
}
