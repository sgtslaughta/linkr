import { expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MenuButton, type MenuItem } from './Menu'

// plain, checkbox and radio items mixed: the keyboard must reach every one of them
const mixed = (on = vi.fn()): MenuItem[] => [
  { label: 'Plain', title: 'p', onSelect: on },
  { label: 'Tick', title: 't', checked: true, onSelect: on },
  { label: 'One', title: 'o', checked: true, radio: true, group: 'Size', onSelect: on },
  { label: 'Two', title: 'w', checked: false, radio: true, group: 'Size', onSelect: on },
  { label: 'Last', title: 'l', onSelect: on },
]

const open = async (items: MenuItem[]) => {
  const user = userEvent.setup()
  render(<MenuButton label="More" title="More" items={items} />)
  await user.click(screen.getByRole('button', { name: 'More' }))
  return user
}
const focused = () => document.activeElement?.textContent

it('opens on the first item whatever its role, then Arrow, Home and End reach checkbox and radio items', async () => {
  const user = await open(mixed().slice(1)) // starts with a checkbox
  expect(focused()).toBe('Tick')
  await user.keyboard('{ArrowDown}')
  expect(focused()).toBe('One')
  await user.keyboard('{ArrowDown}{ArrowDown}')
  expect(focused()).toBe('Last')
  await user.keyboard('{ArrowDown}')
  expect(focused()).toBe('Tick') // wraps
  await user.keyboard('{ArrowUp}')
  expect(focused()).toBe('Last')
  await user.keyboard('{Home}')
  expect(focused()).toBe('Tick')
  await user.keyboard('{End}')
  expect(focused()).toBe('Last')
})

it('radio items: menuitemradio with aria-checked, a round indicator, inside a labelled group', async () => {
  const user = await open(mixed())
  const one = screen.getByRole('menuitemradio', { name: 'One' })
  expect(one).toHaveAttribute('aria-checked', 'true')
  expect(screen.getByRole('menuitemradio', { name: 'Two' })).toHaveAttribute('aria-checked', 'false')
  expect(one.querySelector('svg circle:not([r="6.5"])')).not.toBeNull() // filled when chosen
  expect(screen.getByRole('menuitemradio', { name: 'Two' }).querySelectorAll('circle')).toHaveLength(1)
  const group = screen.getByRole('group', { name: 'Size' })
  expect(group).toContainElement(one)
  expect(group).not.toContainElement(screen.getByRole('menuitem', { name: 'Last' }))
  await user.keyboard('{Escape}')
})

it('Enter and Space activate checkbox and radio items', async () => {
  const on = vi.fn()
  const user = await open(mixed(on))
  await user.keyboard('{ArrowDown}{Enter}')
  expect(on).toHaveBeenCalledTimes(1)
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown} ')
  expect(on).toHaveBeenCalledTimes(2)
})

it('a menu wider than the room either side of its button stays 8px inside a phone viewport', async () => {
  const rect = (left: number, width: number) => ({ left, right: left + width, width, top: 40, bottom: 72, height: 32, x: left, y: 40, toJSON: () => ({}) }) as DOMRect
  const w = innerWidth
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: 390 })
  // where the menu lands: right-aligned to the button (182) once placed 'end', or 8px in when the CSS fixes it there
  let fixed = false
  const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this.getAttribute('role') !== 'menu') return rect(150, 32) // button at 150-182: 300px fits neither side
    return fixed ? rect(8, 300) : this.getAttribute('data-x') === 'end' ? rect(182 - 300, 300) : rect(0, 300)
  })
  const user = await open(mixed())
  const menu = screen.getByRole('menu')
  expect(menu).toHaveAttribute('data-x', 'end') // its left edge lands at 182 - 300 = -118
  expect(menu.style.translate).toBe('126px 0') // to 8
  await user.keyboard('{Escape}')
  fixed = true // the top bar's menus on phones: placed 8px in by the CSS
  await user.click(screen.getByRole('button', { name: 'More' }))
  expect(screen.getByRole('menu').style.translate).toBe('')
  spy.mockRestore()
  Object.defineProperty(window, 'innerWidth', { configurable: true, value: w })
})
