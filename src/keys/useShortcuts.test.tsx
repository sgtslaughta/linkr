import { act, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useShortcuts } from './useShortcuts'
import { useLibrary } from '../store/library'
import { SAMPLE } from '../sample'

const drag = vi.hoisted(() => ({ on: false }))
vi.mock('../ui/Dnd', () => ({ isDragging: () => drag.on }))

const next = vi.fn()
const palette = vi.fn()
const open = vi.fn()
const openGroup = vi.fn()

function Harness() {
  useShortcuts({ next, palette, open, openGroup })
  return (
    <div>
      <input aria-label="field" />
      <div contentEditable suppressContentEditableWarning data-testid="ce" />
      <button>btn</button>
      <div role="dialog" id="m" />
    </div>
  )
}

beforeEach(() => {
  vi.clearAllMocks()
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
})

test('fires on body, not while typing; palette still fires in inputs', async () => {
  const user = userEvent.setup()
  const { getByLabelText, getByTestId } = render(<Harness />)
  await user.keyboard('j')
  expect(next).toHaveBeenCalledTimes(1)
  await user.click(getByLabelText('field'))
  await user.keyboard('j')
  await user.click(getByTestId('ce'))
  await user.keyboard('j')
  expect(next).toHaveBeenCalledTimes(1)
  await user.click(getByLabelText('field'))
  await user.keyboard('{Control>}k{/Control}')
  expect(palette).toHaveBeenCalledTimes(1)
})

test('modifiers block plain keys; open ignores focused buttons; o ignores repeat', async () => {
  const user = userEvent.setup()
  const { getByText } = render(<Harness />)
  await user.keyboard('{Control>}j{/Control}')
  expect(next).not.toHaveBeenCalled()
  await user.keyboard('{Enter}')
  expect(open).toHaveBeenCalledTimes(1)
  await user.click(getByText('btn'))
  await user.keyboard('{Enter}')
  expect(open).toHaveBeenCalledTimes(1)
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'o', repeat: true, bubbles: true }))
  expect(openGroup).not.toHaveBeenCalled()
  await user.click(document.body)
  await user.keyboard('o')
  expect(openGroup).toHaveBeenCalledTimes(1)
})

test('inert while a modal is open', async () => {
  const user = userEvent.setup()
  const { container } = render(<Harness />)
  container.querySelector('#m')?.setAttribute('aria-modal', 'true')
  await user.keyboard('j')
  expect(next).not.toHaveBeenCalled()
})

test('user overrides rebind', async () => {
  const user = userEvent.setup()
  act(() => useLibrary.getState().load({ ...structuredClone(SAMPLE), settings: { ...SAMPLE.settings, shortcuts: { next: 'n' } } }))
  render(<Harness />)
  await user.keyboard('j')
  expect(next).not.toHaveBeenCalled()
  await user.keyboard('n')
  expect(next).toHaveBeenCalledTimes(1)
})

test('ignores keys during IME composition', () => {
  render(<Harness />)
  document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'j', isComposing: true, bubbles: true }))
  expect(next).not.toHaveBeenCalled()
})

test('no shortcut fires mid-drag', async () => {
  const user = userEvent.setup()
  render(<Harness />)
  drag.on = true
  await user.keyboard('{Control>}k{/Control}j')
  drag.on = false
  expect(palette).not.toHaveBeenCalled()
  expect(next).not.toHaveBeenCalled()
})
