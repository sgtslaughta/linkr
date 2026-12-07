import { act, fireEvent, render, screen } from '@testing-library/react'
import { HowItWorks, STEP_MS } from './HowItWorks'
import { STEPS } from './HowItWorksScenes'

const bar = (n: number) => screen.getByRole('button', { name: `Step ${n}: ${STEPS[n - 1].title}` })
const current = () => STEPS.findIndex((_, i) => bar(i + 1).getAttribute('aria-current') === 'step') + 1
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms))

function setReduced(on: boolean) {
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: on && q.includes('reduce'),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
}
function setHidden(h: boolean) {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => h })
  act(() => void document.dispatchEvent(new Event('visibilitychange')))
}

beforeEach(() => {
  vi.useFakeTimers()
  setReduced(false)
})
afterEach(() => {
  setHidden(false)
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

test('shows all copy and the privacy line', () => {
  render(<HowItWorks />)
  for (const s of STEPS) {
    expect(screen.getByText(s.title)).toBeInTheDocument()
    expect(screen.getByText(s.text)).toBeInTheDocument()
  }
  for (const t of ['Runs entirely in your browser', 'No Linkr servers', 'Your file, your storage']) expect(screen.getByText(t)).toBeInTheDocument()
  expect(current()).toBe(1)
})

test('advances every 3.5 s and wraps', () => {
  render(<HowItWorks />)
  wait(STEP_MS - 100)
  expect(current()).toBe(1)
  wait(100)
  expect(current()).toBe(2)
  wait(STEP_MS * 3)
  expect(current()).toBe(1)
})

test('auto-advance is not announced; a chosen step is', () => {
  const { container } = render(<HowItWorks />)
  const live = container.querySelector('[aria-live="polite"]')!
  wait(STEP_MS)
  expect(live).toHaveTextContent('')
  fireEvent.click(bar(3))
  expect(current()).toBe(3)
  expect(live).toHaveTextContent(STEPS[2].text)
  wait(STEP_MS)
  expect(current()).toBe(4)
  expect(live).toHaveTextContent('')
})

test('a bar jumps to its step and restarts the clock', () => {
  render(<HowItWorks />)
  wait(3000)
  fireEvent.click(bar(4))
  expect(current()).toBe(4)
  wait(STEP_MS - 100)
  expect(current()).toBe(4)
  wait(100)
  expect(current()).toBe(1)
})

test('hover pauses', () => {
  render(<HowItWorks />)
  const fig = screen.getByRole('figure')
  fireEvent.mouseEnter(fig)
  wait(STEP_MS * 2)
  expect(current()).toBe(1)
  fireEvent.mouseLeave(fig)
  wait(STEP_MS)
  expect(current()).toBe(2)
})

test('keyboard focus pauses until focus leaves', () => {
  render(<HowItWorks />)
  act(() => bar(1).focus()) // as on dialog open: no key press yet, so no pause
  wait(STEP_MS)
  expect(current()).toBe(2)
  fireEvent.keyDown(document.body, { key: 'Tab' })
  act(() => bar(3).focus())
  wait(STEP_MS * 2)
  expect(current()).toBe(2)
  act(() => bar(3).blur())
  wait(STEP_MS)
  expect(current()).toBe(3)
})

test('pause button toggles and holds the step', () => {
  render(<HowItWorks />)
  const pp = screen.getByRole('button', { name: 'Pause animation' })
  expect(pp).toHaveAttribute('aria-pressed', 'false')
  fireEvent.click(pp)
  expect(pp).toHaveAttribute('aria-pressed', 'true')
  expect(screen.getByRole('figure')).toHaveAttribute('data-paused')
  wait(STEP_MS * 2)
  expect(current()).toBe(1)
  fireEvent.click(pp)
  expect(pp).toHaveAttribute('aria-pressed', 'false')
  wait(STEP_MS)
  expect(current()).toBe(2)
})

test('a hidden document pauses', () => {
  render(<HowItWorks />)
  setHidden(true)
  wait(STEP_MS * 2)
  expect(current()).toBe(1)
  setHidden(false)
  wait(STEP_MS)
  expect(current()).toBe(2)
})

test('reduced motion: no auto-advance, no pause button, bars still jump', () => {
  setReduced(true)
  render(<HowItWorks />)
  wait(STEP_MS * 3)
  expect(current()).toBe(1)
  expect(screen.queryByRole('button', { name: 'Pause animation' })).toBeNull()
  fireEvent.click(bar(2))
  expect(current()).toBe(2)
  wait(STEP_MS * 2)
  expect(current()).toBe(2)
})

test('Dialog does not open on the pause button', async () => {
  const { Dialog } = await import('../kit/Dialog')
  render(
    <Dialog open title="T" onClose={() => {}}>
      <HowItWorks />
      <button type="button">Start fresh</button>
    </Dialog>,
  )
  expect(screen.getByRole('button', { name: 'Start fresh' })).toHaveFocus()
})

test('step 2 names GitHub, not only Gist', () => {
  render(<HowItWorks />)
  expect(screen.getByText(/this browser, a drive, GitHub, GitLab or an S3 bucket/)).toBeInTheDocument()
  expect(screen.queryByText(/Gist/)).toBeNull()
})

test('each step holds for 5000 ms', () => {
  expect(STEP_MS).toBe(5000)
})

test('step 3 scene labels the destination "Your browser" like the source "Your storage"', () => {
  const { container } = render(<HowItWorks />)
  const scene = container.querySelector('.s2')!
  expect(scene).toHaveTextContent('Your storage')
  expect(scene).toHaveTextContent('Your browser')
})
