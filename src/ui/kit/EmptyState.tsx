import type { ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import { HelpLink } from '../help/HelpLink'

interface EmptyStateProps {
  /** Wrap user text (a query) in <Typed> so the uppercase title style keeps its case. */
  title: ReactNode
  helper: ReactNode
  icon?: LucideIcon
  /** Buttons after `children`, in order. */
  actions?: { label: string; onClick(): void }[]
  /** A help topic id: adds a help link after the buttons. */
  help?: string
  children?: ReactNode
  /** Below the buttons (e.g. a tip). */
  foot?: ReactNode
  /** Heading level, to fit the surrounding outline. Default 2. */
  level?: 2 | 3 | 4
}

/** User text inside an EmptyState title, kept as typed (P1-080): “zzzz”, not “ZZZZ”. */
export const Typed = ({ text }: { text: string }) => <>“<span className="empty-q">{text}</span>”</>

/** Placeholder for an empty list, view or dialog: what is missing and how to fill it. */
export function EmptyState({ title, helper, icon: Icon, actions, help, children, foot, level = 2 }: EmptyStateProps) {
  const H = `h${level}` as const
  const acts = !!(children || actions?.length)
  return (
    <>
    <div className="empty-state" role="status">
      {Icon && <Icon size={24} strokeWidth={1.5} aria-hidden className="empty-state-i" />}
      <H className="empty-state-t">{title}</H>
      <p>
        {helper}
        {/* a no-break space: the "?" stays on the helper's last line, never alone on one (P2-070) */}
        {help && <span className="nowrap">{'\u00a0'}<HelpLink topic={help} /></span>}
      </p>
      {acts && (
        <div className="empty-state-a">
          {children}
          {actions?.map((a, i) => (
            <button key={a.label} type="button" data-tip="none" className={i === 0 && !children ? 'btn pri' : 'btn'} onClick={a.onClick}>{a.label}</button>
          ))}
        </div>
      )}
    </div>
    {foot}
    </>
  )
}
