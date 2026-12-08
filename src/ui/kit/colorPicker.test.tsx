import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { ColorPicker } from './ColorPicker'
import { hsvToHex } from './colorMath'

function Harness({ initial = '#FF0000', allowNone = false, label = 'Accent', onCommit = (() => {}) as (hex: string) => void }) {
  const [v, setV] = useState(initial)
  return (
    <>
      <ColorPicker label={label} value={v} onChange={setV} onCommit={onCommit} allowNone={allowNone} />
      <output data-testid="v">{v}</output>
    </>
  )
}
const value = () => screen.getByTestId('v').textContent
const trigger = (name = 'Accent color picker') => screen.getByRole('button', { name })

beforeEach(() => {
  document.documentElement.style.removeProperty('--tag1')
  act(() => {
    const c = structuredClone(SAMPLE)
    c.settings.tags = {}
    useLibrary.getState().load(c, false)
  })
})

test('the trigger names its field, says it opens a dialog, and opens the picker on the plane', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  const t = trigger()
  expect(t).toHaveAttribute('aria-haspopup', 'dialog')
  expect(t).toHaveAttribute('aria-expanded', 'false')
  await user.click(t)
  expect(t).toHaveAttribute('aria-expanded', 'true')
  const dlg = screen.getByRole('dialog', { name: 'Accent color' })
  expect(within(dlg).getByRole('slider', { name: 'Saturation and brightness' })).toHaveFocus()
  expect(within(dlg).getByRole('slider', { name: 'Hue' })).toHaveAttribute('type', 'range')
  expect(within(dlg).getByRole('textbox', { name: 'Hex' })).toHaveValue('#FF0000')
  expect(document.querySelector('input[type=color]')).toBeNull()
})

test('a label that already says color is not doubled', () => {
  render(<Harness label="Label color" />)
  expect(trigger('Label color picker')).toBeInTheDocument()
})

test('arrows move saturation and brightness by 1%, Shift by 10%', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(trigger())
  const plane = screen.getByRole('slider', { name: 'Saturation and brightness' })
  expect(plane).toHaveAttribute('aria-valuetext', 'saturation 100%, brightness 100%')
  await user.keyboard('{ArrowLeft}')
  expect(value()).toBe(hsvToHex({ h: 0, s: 0.99, v: 1 }))
  await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
  expect(value()).toBe(hsvToHex({ h: 0, s: 0.99, v: 0.9 }))
  expect(plane).toHaveAttribute('aria-valuetext', 'saturation 99%, brightness 90%')
})

test('the hue slider changes the hue', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(trigger())
  fireEvent.change(screen.getByRole('slider', { name: 'Hue' }), { target: { value: '120' } })
  expect(value()).toBe('#00FF00')
})

test('hex entry applies on Enter; invalid text is flagged and not applied', async () => {
  const onCommit = vi.fn()
  const user = userEvent.setup()
  render(<Harness onCommit={onCommit} />)
  await user.click(trigger())
  const hex = screen.getByRole('textbox', { name: 'Hex' })
  await user.clear(hex)
  await user.type(hex, 'zz{Enter}')
  expect(hex).toHaveAttribute('aria-invalid', 'true')
  expect(screen.getByRole('alert')).toHaveTextContent('Use a hex color like #E4002B')
  expect(value()).toBe('#FF0000')
  await user.clear(hex)
  await user.type(hex, '#1f3fff{Enter}')
  expect(value()).toBe('#1F3FFF')
  expect(onCommit).toHaveBeenLastCalledWith('#1F3FFF')
  expect(hex).toHaveValue('#1F3FFF')
  expect(hex).not.toHaveAttribute('aria-invalid', 'true')
})

test('swatches: theme tag colors and colors used in the library, deduped; a click applies one', async () => {
  document.documentElement.style.setProperty('--tag1', '#112233')
  act(() => useLibrary.getState().edit((d) => void (d.settings.tags = { a: { color: '#abcdef' }, b: { color: '#ABCDEF' } })))
  const onCommit = vi.fn()
  const user = userEvent.setup()
  render(<Harness onCommit={onCommit} />)
  await user.click(trigger())
  expect(screen.getAllByRole('button', { name: 'Use #ABCDEF' })).toHaveLength(1)
  await user.click(screen.getByRole('button', { name: 'Use #112233' }))
  expect(value()).toBe('#112233')
  expect(onCommit).toHaveBeenLastCalledWith('#112233')
})

test('Esc closes, returns focus to the trigger and commits a changed pick once', async () => {
  const onCommit = vi.fn()
  const user = userEvent.setup()
  render(<Harness onCommit={onCommit} />)
  await user.click(trigger())
  await user.keyboard('{ArrowLeft}{ArrowLeft}')
  expect(onCommit).not.toHaveBeenCalled()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger()).toHaveFocus()
  expect(onCommit).toHaveBeenCalledTimes(1)
  expect(onCommit).toHaveBeenCalledWith(hsvToHex({ h: 0, s: 0.98, v: 1 }))
})

test('closing without a change commits nothing', async () => {
  const onCommit = vi.fn()
  const user = userEvent.setup()
  render(<Harness onCommit={onCommit} />)
  await user.click(trigger())
  await user.keyboard('{Escape}')
  expect(onCommit).not.toHaveBeenCalled()
})

test('No color clears the value and closes, only when allowed', async () => {
  const onCommit = vi.fn()
  const user = userEvent.setup()
  const { unmount } = render(<Harness onCommit={onCommit} />)
  await user.click(trigger())
  expect(screen.queryByRole('button', { name: 'No color' })).toBeNull()
  unmount()
  render(<Harness allowNone onCommit={onCommit} />)
  await user.click(trigger())
  await user.click(screen.getByRole('button', { name: 'No color' }))
  expect(value()).toBe('')
  expect(onCommit).toHaveBeenLastCalledWith('')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(trigger()).toHaveFocus()
})

test('an empty value shows the none pattern and starts at the accent', async () => {
  document.documentElement.style.setProperty('--accent', '#1F3FFF')
  const user = userEvent.setup()
  render(<Harness initial="" allowNone />)
  expect(trigger().querySelector('.cp-none')).not.toBeNull()
  await user.click(trigger())
  expect(screen.getByRole('textbox', { name: 'Hex' })).toHaveValue('#1F3FFF')
  document.documentElement.style.removeProperty('--accent')
})

test('a press outside closes the picker', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Harness />
      <button type="button">Elsewhere</button>
    </>,
  )
  await user.click(trigger())
  await user.click(screen.getByRole('button', { name: 'Elsewhere' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})
