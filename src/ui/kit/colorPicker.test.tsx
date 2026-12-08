import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { SAMPLE } from '../../sample'
import { useLibrary } from '../../store/library'
import { ColorPicker } from './ColorPicker'
import { hsvToHex } from './colorMath'
import { useColorSuggestions } from '../useColorSuggestions'

function Harness({ initial = '#FF0000', allowNone = false, alpha = false, label = 'Accent', onCommit = (() => {}) as (hex: string) => void }) {
  const [v, setV] = useState(initial)
  const suggestions = useColorSuggestions()
  return (
    <>
      <ColorPicker label={label} value={v} onChange={setV} onCommit={onCommit} allowNone={allowNone} alpha={alpha} suggestions={suggestions} />
      <output data-testid="v">{v}</output>
    </>
  )
}
const value = () => screen.getByTestId('v').textContent
const trigger = (name = 'Accent color picker') => screen.getByRole('button', { name })

beforeEach(() => {
  document.documentElement.style.removeProperty('--tag-1')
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

test('a label that already says color is not doubled; one that merely ends in it is', () => {
  render(<Harness label="Label color" />)
  expect(trigger('Label color picker')).toBeInTheDocument()
  render(<Harness label="Watercolor" />)
  expect(trigger('Watercolor color picker')).toBeInTheDocument()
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
  document.documentElement.style.setProperty('--tag-1', '#112233')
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

test('alpha: an Opacity slider seeded from rgba(); output is always rgba()', async () => {
  const user = userEvent.setup()
  render(<Harness initial="rgba(0, 0, 0, 0.2)" alpha />)
  await user.click(trigger())
  const op = screen.getByRole('slider', { name: 'Opacity' })
  expect(op).toHaveValue('20')
  expect(op).toHaveAttribute('aria-valuetext', '20%')
  fireEvent.change(op, { target: { value: '50' } })
  expect(value()).toBe('rgba(0, 0, 0, 0.5)')
  const hex = screen.getByRole('textbox', { name: 'Hex' })
  await user.clear(hex)
  await user.type(hex, '#FF0000{Enter}')
  expect(value()).toBe('rgba(255, 0, 0, 0.5)')
})

test('alpha: hex8 seeds the opacity; an empty value starts at black, 20%', async () => {
  const user = userEvent.setup()
  const { unmount } = render(<Harness initial="#FF000080" alpha />)
  await user.click(trigger())
  expect(screen.getByRole('slider', { name: 'Opacity' })).toHaveValue('50')
  unmount()
  render(<Harness initial="" alpha allowNone />)
  await user.click(trigger())
  expect(screen.getByRole('slider', { name: 'Opacity' })).toHaveValue('20')
  expect(screen.getByRole('textbox', { name: 'Hex' })).toHaveValue('#000000')
})

test('opaque pickers have no Opacity slider', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  await user.click(trigger())
  expect(screen.queryByRole('slider', { name: 'Opacity' })).toBeNull()
})

test('a grey keeps the current hue', async () => {
  const user = userEvent.setup()
  render(<Harness initial="#00FF00" />)
  await user.click(trigger())
  const hex = screen.getByRole('textbox', { name: 'Hex' })
  await user.clear(hex)
  await user.type(hex, '#808080{Enter}')
  expect(screen.getByRole('slider', { name: 'Hue' })).toHaveValue('120')
})

test('focus leaving the trigger or the picker closes it', async () => {
  const user = userEvent.setup()
  render(
    <>
      <Harness />
      <button type="button">Elsewhere</button>
    </>,
  )
  await user.click(trigger())
  act(() => screen.getByRole('button', { name: 'Elsewhere' }).focus())
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('closing keeps a valid hex typed but not yet applied', async () => {
  const onCommit = vi.fn()
  const user = userEvent.setup()
  render(<Harness onCommit={onCommit} />)
  await user.click(trigger())
  const hex = screen.getByRole('textbox', { name: 'Hex' })
  await user.clear(hex)
  await user.type(hex, '#123456')
  await user.keyboard('{Escape}')
  expect(onCommit).toHaveBeenLastCalledWith('#123456')
})
