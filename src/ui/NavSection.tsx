import { useState, type ReactNode } from 'react'
import { ChevronRight } from 'lucide-react'
import { Tooltip } from './tooltip/Tooltip'

const KEY = 'linkr:nav-collapsed'

const read = (): string[] => {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

/** Collapsed nav sections, per device (localStorage, never the YAML). */
function useCollapsed(id: string): [boolean, () => void] {
  const [collapsed, set] = useState(() => read().includes(id))
  const toggle = () => {
    const next = !collapsed
    set(next)
    try {
      localStorage.setItem(KEY, JSON.stringify([...read().filter((x) => x !== id), ...(next ? [id] : [])]))
    } catch {
      /* private mode / quota: the section still toggles for this session */
    }
  }
  return [collapsed, toggle]
}

interface Props {
  /** stable id: the storage key and the DOM ids (`${id}-label`, `${id}-body`) */
  id: string
  title: string
  count: number
  /** small buttons at the end of the header, outside the heading (so not part of its name) */
  actions?: ReactNode
  children: ReactNode
}

/** A nav section behind a disclosure header: chevron, title, count. */
export function NavSection({ id, title, count, actions, children }: Props) {
  const [collapsed, toggle] = useCollapsed(id)
  const head = (
    <h2 className="cap nav-cap">
      <Tooltip label={collapsed ? `Show ${title.toLowerCase()}` : `Hide ${title.toLowerCase()}`}>
        <button className="nav-toggle" aria-expanded={!collapsed} aria-controls={`${id}-body`} onClick={toggle}>
          <ChevronRight className="chev" size={14} strokeWidth={2} aria-hidden />
          <span id={`${id}-label`}>{title}</span>
          {count > 0 && <span className="count">{count.toLocaleString()}</span>}
        </button>
      </Tooltip>
    </h2>
  )
  return (
    <section className="nav-sec">
      {actions ? (
        <div className="nav-head">
          {head}
          {actions}
        </div>
      ) : (
        head
      )}
      <div id={`${id}-body`} hidden={collapsed}>
        {children}
      </div>
    </section>
  )
}
