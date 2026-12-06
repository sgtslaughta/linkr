import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'

export interface MenuItem {
  label: string
  title: string
  onSelect(): void
  disabled?: boolean
  shortcut?: string
  /** A toggle: rendered as menuitemcheckbox with this state. */
  checked?: boolean
  /** ContextMenu: a separator before this item */
  sep?: boolean
}

/** A toggle's state: a 16px outlined box in currentColor, ticked when on (an empty box reads as off). */
const CheckBox = ({ on }: { on: boolean }) => (
  <svg className="mb-box" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <rect x="1.5" y="1.5" width="13" height="13" rx="1" stroke="currentColor" strokeWidth="1.5" />
    {on && <path d="M4.5 8.25 7 10.75l4.5-5.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />}
  </svg>
)

interface MenuButtonProps {
  label: string
  title: string
  items: MenuItem[]
  /** Makes the button icon-only; `label` becomes its accessible name. */
  icon?: ReactNode
  /** Icon shown before the visible label; the label sits in `.lbl`, so narrow layouts can hide it. */
  lead?: ReactNode
}

/** WAI-ARIA menu button: arrows/Home/End move, Enter/Space choose, Esc closes and refocuses the button. */
export function MenuButton({ label, title, items, icon, lead }: MenuButtonProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (open) menu.current?.querySelectorAll<HTMLElement>('[role=menuitem]')[active]?.focus()
  }, [open, active])

  // Open towards the side with room: flip left/up when the default (below, right-aligned) would overflow.
  useLayoutEffect(() => {
    const m = menu.current
    const b = button.current?.getBoundingClientRect()
    if (!open || !m || !b) return
    const { width, height } = m.getBoundingClientRect()
    m.dataset.x = b.right - width < 8 && b.left + width <= innerWidth - 8 ? 'start' : 'end'
    m.dataset.y = b.bottom + 4 + height > innerHeight - 8 && b.top - 4 - height >= 8 ? 'up' : 'down'
  }, [open])

  // A click anywhere else closes the menu without stealing focus back.
  useEffect(() => {
    if (!open) return
    const away = (e: PointerEvent) => wrap.current?.contains(e.target as Node) || setOpen(false)
    document.addEventListener('pointerdown', away)
    return () => document.removeEventListener('pointerdown', away)
  }, [open])

  const show = (i: number) => {
    setActive(i)
    setOpen(true)
  }
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const choose = (item: MenuItem) => {
    if (item.disabled) return
    close()
    item.onSelect()
  }

  const onButtonKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      e.stopPropagation()
      show(e.key === 'ArrowDown' ? 0 : items.length - 1)
    }
  }

  const onMenuKey = (e: KeyboardEvent) => {
    if (e.key === 'Tab') return setOpen(false) // let Tab through: a surrounding Dialog wraps it
    e.stopPropagation() // keep list shortcuts (j/k/o, arrows) out of the open menu
    const n = items.length
    const move: Record<string, number> = { ArrowDown: (active + 1) % n, ArrowUp: (active - 1 + n) % n, Home: 0, End: n - 1 }
    if (e.key in move) setActive(move[e.key])
    else if (e.key === 'Enter' || e.key === ' ') choose(items[active])
    else if (e.key === 'Escape') close()
    else return
    e.preventDefault()
  }

  return (
    <div className="mb" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={icon ? 'btn icon' : 'btn'}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        aria-label={icon || lead ? label : undefined}
        title={title}
        onClick={() => (open ? setOpen(false) : show(0))}
        onKeyDown={onButtonKey}
      >
        {icon ?? (lead ? <>{lead}<span className="lbl">{label}</span></> : label)}
      </button>
      {open && (
        <div ref={menu} id={id} className="mb-list" role="menu" aria-label={label} onKeyDown={onMenuKey}>
          {items.map((item, i) => (
            <div
              key={i}
              role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
              aria-checked={item.checked}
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
              {item.checked !== undefined && <CheckBox on={item.checked} />}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
