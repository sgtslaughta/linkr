import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Banner } from './Banner'
import { Shell } from './Shell'
import { SaveStatus } from './SaveStatus'
import { SAMPLE } from '../sample'
import { useLibrary, type SaveStatus as Status } from '../store/library'
import { useSources } from '../storage/connect'
import { AT_RISK } from '../storage/messages'
import { TIP_ID } from './tooltip/tipNode'

const sync = vi.hoisted(() => ({ unsaved: true, needs: false }))
vi.mock('../storage/sync', async (orig) => ({ ...(await orig<typeof import('../storage/sync')>()), hasUnsaved: () => sync.unsaved, needsFileAccess: () => sync.needs }))
beforeEach(() => void ((sync.unsaved = true), (sync.needs = false)))

const fns = () => ({ onUnlock: vi.fn(), onSources: vi.fn(), onSaveCopy: vi.fn() })
const source = (sample = false) => act(() => useSources.setState({ ready: true, sources: [{ id: 's', name: 'Home' } as never], activeId: 's', sample }))
const state = (status: Status, message = '', readOnly = false) =>
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE), readOnly)
    useLibrary.getState().setStatus(status, message)
  })

afterEach(() => act(() => {
  useSources.setState({ sources: [], activeId: null, sample: false })
  useLibrary.getState().load(structuredClone(SAMPLE))
}))

test('demo: one action in the banner, "Keep in this browser"; Get started lives in the chip', () => {
  act(() => useSources.setState({ ready: true, sources: [], activeId: null }))
  render(<Banner demo={false} {...fns()} />)
  const note = screen.getByRole('note')
  expect(within(note).getByRole('button', { name: 'Keep in this browser' })).toBeInTheDocument()
  expect(within(note).queryByRole('button', { name: /Get started/ })).toBeNull()
  expect(note).toHaveTextContent('Keep it in this browser, or choose Get started') // the two calls to action, told apart (P2-060)
  render(<SaveStatus onClick={() => {}} />)
  expect(screen.getByRole('button', { name: /^Get started/ })).toHaveTextContent('Get started')
})

test('a failed save says why and what to do in the banner text, not only in a tooltip', async () => {
  source()
  state('error', 'The source refused the write')
  const f = fns()
  render(<Banner demo={false} {...f} />)
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent("Couldn't save: The source refused the write")
  expect(alert.closest(`#${TIP_ID}`)).toBeNull()
  expect(within(alert).getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  expect(alert.querySelector('.banner-tag')).toHaveClass('bad') // red like the chip, not the yellow sign (P2-079)
  await userEvent.click(within(alert).getByRole('button', { name: 'Open Sources' }))
  expect(f.onSources).toHaveBeenCalledOnce()
})

test('an error that is not a failed save is shown as is: no save prefix, no doubled period', () => {
  sync.unsaved = false
  source()
  state('error', 'Unsaved edits to Home on this device were set aside.')
  render(<Banner demo={false} {...fns()} />)
  const alert = screen.getByRole('alert')
  expect(alert).toHaveTextContent('Unsaved edits to Home on this device were set aside.')
  expect(alert).not.toHaveTextContent(/Couldn't save|kept in this tab|\.\./)
})

test('a failed save whose message ends in a period is not doubled', () => {
  source()
  state('error', 'Linkr can’t save to this file. Select Allow saving.')
  render(<Banner demo={false} {...fns()} />)
  expect(screen.getByRole('alert')).toHaveTextContent("Couldn't save: Linkr can’t save to this file. Select Allow saving. Your edits are kept in this tab.")
  expect(screen.getByRole('alert')).not.toHaveTextContent('..')
})

test('a file waiting for permission is a neutral note with one action, not an error (P2-022)', () => {
  sync.needs = true
  source()
  state('error', 'Linkr needs your OK to save to linkr.yaml. Choose Allow saving.')
  render(<Banner demo={false} {...fns()} />)
  expect(screen.queryByRole('alert')).toBeNull()
  const note = screen.getByRole('note')
  expect(note).toHaveTextContent('Linkr needs your OK to save to linkr.yaml. Choose Allow saving.')
  expect(note).not.toHaveTextContent(/Error|Not saved|Couldn't/)
  expect(within(note).getByRole('button', { name: 'Allow saving' })).toBeInTheDocument()
})

test('offline with edits at risk says not to close the tab', () => {
  source()
  state('offline', `Network unreachable. ${AT_RISK}`)
  render(<Banner demo={false} {...fns()} />)
  expect(screen.getByRole('alert')).toHaveTextContent("don't close this tab")
})

test('a read-only source offers "Save a copy…", which opens the Sources wizard', async () => {
  source()
  state('saved', '', true)
  const f = fns()
  render(<Banner demo={false} {...f} />)
  await userEvent.click(screen.getByRole('button', { name: 'Save a copy…' }))
  expect(f.onSaveCopy).toHaveBeenCalledOnce()
  expect(screen.getByRole('note')).toHaveTextContent('This library is read-only. Save a copy to edit it.')
})

test('the chip of a read-only source says Read-only, not Saved', () => {
  source()
  state('saved', '', true)
  render(<SaveStatus onClick={() => {}} />)
  const b = screen.getByRole('button', { name: /^Sync:/ })
  expect(b).toHaveAccessibleName('Sync: Read-only · Home')
  expect(b.querySelector('.sync-short')).toHaveTextContent('Read-only')
})

test('while a chosen source opens over the demo, the list is skeletons, never the demo links', () => {
  source(true)
  state('idle', '', true)
  render(<><Banner demo={false} {...fns()} /><Shell /></>)
  expect(screen.getByRole('note')).toHaveTextContent('Opening your library…')
  expect(screen.getByRole('main').querySelector('.skel')).not.toBeNull()
  expect(screen.queryByText(SAMPLE.groups[0].links[0].title)).toBeNull()
})

test.each<[Status, string]>([['saving', 'Saving'], ['idle', 'Opening'], ['offline', 'Offline']])('compact chip keeps one word for %s', (s, word) => {
  source()
  state(s)
  render(<SaveStatus onClick={() => {}} />)
  expect(screen.getByRole('button', { name: /^Sync:/ }).querySelector('.sync-short')).toHaveTextContent(word)
})
