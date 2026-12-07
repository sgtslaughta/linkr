import { beforeEach, expect, test, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear, keys } from 'idb-keyval'
import App from '../App'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { boot, useSources } from './connect'
import { hasUnsaved } from './unsaved'

const lib = () => useLibrary.getState()
const title = () => lib().collection.groups[0].links[0].title
const rename = () => act(() => lib().edit((d) => void (d.groups[0].links[0].title = 'Edited')))

beforeEach(async () => {
  await clear()
  useSources.setState({ ready: false, sources: [], activeId: null, sample: false })
})

test('the sample is an editable sandbox: edits work, nothing is cached, nothing is unsaved', async () => {
  await boot()
  expect(lib().readOnly).toBe(false)
  rename()
  expect(title()).toBe('Edited')
  expect(useSources.getState().sample).toBe(true) // an edit does not end the sample
  expect(hasUnsaved()).toBe(false)
  await new Promise((r) => setTimeout(r, 50))
  expect(await keys()).toEqual([]) // no source, no cache, no draft
})

test('reload brings back the pristine sample', async () => {
  await boot()
  rename()
  await boot()
  expect(title()).toBe(SAMPLE.groups[0].links[0].title)
})

test('Keep a copy makes a browser library holding the edits', async () => {
  render(<App />)
  await screen.findByText("Sample library: changes aren't saved")
  rename()
  await userEvent.click(screen.getByRole('button', { name: 'Keep a copy' }))
  await vi.waitFor(() => expect(useSources.getState().activeId).not.toBeNull())
  await vi.waitFor(() => expect(screen.queryByText("Sample library: changes aren't saved")).toBeNull())
  expect(useSources.getState().sources[0].kind).toBe('idb')
  expect(title()).toBe('Edited')
})
