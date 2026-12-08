import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { Tooltip } from '../tooltip/Tooltip'

export interface MenuItem {
  label: string
  title: string
  onSelect(): void
  disabled?: boolean
  shortcut?: string
  /** A toggle: rendered as menuitemcheckbox with this state (menuitemradio when `radio`). */
  checked?: boolean
  /** With `checked`: one choice of a set, rendered as menuitemradio with a round indicator. */
  radio?: boolean
  /** Consecutive items sharing a group name sit in a role=group with that aria-label. */
  group?: string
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

/** A radio choice: an outlined circle, filled when chosen (same language as the checkbox). */
const RadioDot = ({ on }: { on: boolean }) => (
  <svg className="mb-box" width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden>
    <circle cx="8" cy="8" r="6.5" stroke="currentColor" strokeWidth="1.5" />
    {on && <circle cx="8" cy="8" r="3.25" fill="currentColor" />}
  </svg>
)

const ITEMS = '[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio]'

interface MenuButtonProps {
  label: string
  title: string
  items: MenuItem[]
  /** Makes the button icon-only; `label` becomes its accessible name. */
  icon?: ReactNode
  /** Icon shown before the visible label; the label sits in `.lbl`, so narrow layouts can hide it. */
  lead?: ReactNode
  /** Visible text with `lead`, when `label` (the accessible name) says more, e.g. "Options" for "Options for Home". */
  text?: string
}

/** WAI-ARIA menu button: arrows/Home/End move, Enter/Space choose, Esc closes and refocuses the button. */
export function MenuButton({ label, title, items, icon, lead, text }: MenuButtonProps) {
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const wrap = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const id = useId()

  useEffect(() => {
    if (open) menu.current?.querySelectorAll<HTMLElement>(ITEMS)[active]?.focus()
  }, [open, active])

  // Open towards the side with room: flip left/up when the default (below, right-aligned) would overflow.
  // Neither side has room (a wide menu on a phone): shift it by its real overflow to stay 8px inside the viewport.
  // Measured where it lands, so a menu the CSS already places (the top bar's, fixed 8px in on phones) never moves.
  useLayoutEffect(() => {
    const m = menu.current
    const b = button.current?.getBoundingClientRect()
    if (!open || !m || !b) return
    m.style.translate = ''
    const { width, height } = m.getBoundingClientRect()
    m.dataset.x = b.right - width < 8 && b.left + width <= innerWidth - 8 ? 'start' : 'end'
    m.dataset.y = b.bottom + 4 + height > innerHeight - 8 && b.top - 4 - height >= 8 ? 'up' : 'down'
    const r = m.getBoundingClientRect()
    const shift = r.left < 8 ? 8 - r.left : Math.min(0, innerWidth - 8 - r.right)
    if (shift) m.style.translate = `${Math.round(shift)}px 0`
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

  const row = (item: MenuItem, i: number) => (
    <div
      key={i}
      role={item.checked === undefined ? 'menuitem' : item.radio ? 'menuitemradio' : 'menuitemcheckbox'}
      aria-checked={item.checked}
      tabIndex={-1}
      className="mb-i"
      title={item.disabled ? undefined : item.title}
      aria-disabled={item.disabled || undefined}
      aria-description={item.disabled ? item.title : undefined}
      aria-keyshortcuts={item.shortcut}
      onClick={() => choose(item)}
      onMouseMove={() => i !== active && setActive(i)}
    >
      <span className="mb-t">
        <span>{item.label}</span>
        {item.disabled && <small className="mb-why" aria-hidden>{item.title}</small>}
      </span>
      {item.shortcut && <kbd aria-hidden>{item.shortcut}</kbd>}
      {item.checked !== undefined && (item.radio ? <RadioDot on={item.checked} /> : <CheckBox on={item.checked} />)}
    </div>
  )

  return (
    <div className="mb" ref={wrap}>
      <Tooltip label={title}>
        <button
          ref={button}
          type="button"
          className={icon ? 'btn icon' : 'btn'}
          aria-haspopup="menu"
          aria-expanded={open}
          aria-controls={open ? id : undefined}
          aria-label={icon || lead ? label : undefined}
          onClick={() => (open ? setOpen(false) : show(0))}
          onKeyDown={onButtonKey}
        >
          {icon ?? (lead ? <>{lead}<span className="lbl">{text ?? label}</span></> : label)}
        </button>
      </Tooltip>
      {open && (
        <div ref={menu} id={id} className="mb-list" role="menu" aria-label={label} onKeyDown={onMenuKey}>
          {groups(items).map((g) =>
            g.name ? (
              <div key={g.run[0].i} role="group" aria-label={g.name}>
                {g.run.map(({ item, i }) => row(item, i))}
              </div>
            ) : (
              row(g.run[0].item, g.run[0].i)
            ),
          )}
        </div>
      )}
    </div>
  )
}

/** Consecutive items with the same `group` become one run; every other item is a run of its own. */
function groups(items: MenuItem[]) {
  const out: { name?: string; run: { item: MenuItem; i: number }[] }[] = []
  items.forEach((item, i) => {
    const last = out[out.length - 1]
    if (item.group && last?.name === item.group) last.run.push({ item, i })
    else out.push({ name: item.group, run: [{ item, i }] })
  })
  return out
}
