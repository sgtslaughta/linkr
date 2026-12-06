import { Fragment, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import type { MenuItem } from './Menu'

interface Props {
  label: string
  items: MenuItem[]
  /** viewport point; the menu flips left / up when it would overflow */
  x: number
  y: number
  /** `refocus`: Esc or a choice (the caller puts focus back); false for a click away */
  onClose(refocus: boolean): void
}

/** WAI-ARIA context menu at a point: arrows/Home/End move, Enter/Space choose, Esc and Tab close (focus goes back). */
export function ContextMenu({ label, items, x, y, onClose }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(0)

  useEffect(() => {
    ref.current?.querySelectorAll<HTMLElement>('[role=menuitem]')[active]?.focus()
  }, [active])

  useLayoutEffect(() => {
    const m = ref.current
    if (!m) return
    const { width, height } = m.getBoundingClientRect()
    m.style.left = `${Math.max(8, x + width > innerWidth - 8 ? x - width : x)}px`
    m.style.top = `${Math.max(8, y + height > innerHeight - 8 ? y - height : y)}px`
  }, [x, y])

  // A click anywhere else, or the window losing focus or size, closes it without moving focus.
  useEffect(() => {
    const away = (e: PointerEvent) => ref.current?.contains(e.target as Node) || onClose(false)
    const gone = () => onClose(false)
    document.addEventListener('pointerdown', away)
    window.addEventListener('resize', gone)
    window.addEventListener('blur', gone)
    return () => {
      document.removeEventListener('pointerdown', away)
      window.removeEventListener('resize', gone)
      window.removeEventListener('blur', gone)
    }
  }, [onClose])

  const choose = (item: MenuItem) => {
    if (item.disabled) return
    onClose(true)
    item.onSelect()
  }
  const onKey = (e: KeyboardEvent) => {
    e.stopPropagation() // keep list shortcuts (j/k/o, arrows, Delete) out of the open menu
    const n = items.length
    const move: Record<string, number> = { ArrowDown: (active + 1) % n, ArrowUp: (active - 1 + n) % n, Home: 0, End: n - 1 }
    if (e.key in move) setActive(move[e.key])
    else if (e.key === 'Enter' || e.key === ' ') choose(items[active])
    else if (e.key === 'Escape' || e.key === 'Tab') onClose(true)
    else return
    e.preventDefault()
  }

  return createPortal(
    <div ref={ref} className="mb-list ctx-menu" role="menu" aria-label={label} style={{ left: x, top: y }} onKeyDown={onKey} onContextMenu={(e) => e.preventDefault()}>
      {items.map((item, i) => (
        <Fragment key={item.label}>
          {item.sep && <div role="separator" className="mb-sep" />}
          <div
            role="menuitem"
            tabIndex={-1}
            className="mb-i"
            title={item.title}
            aria-disabled={item.disabled || undefined}
            aria-keyshortcuts={item.shortcut}
            onClick={() => choose(item)}
            onMouseMove={() => i !== active && setActive(i)}
          >
            <span>{item.label}</span>
            {item.shortcut && <kbd aria-hidden>{item.shortcut}</kbd>}
          </div>
        </Fragment>
      ))}
    </div>,
    document.body,
  )
}
