import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { clear } from 'idb-keyval'
import { emptyCollection } from '../../model/types'
import { activeSource } from '../../storage/connect'
import { closeSession, saveNow } from '../../storage/sync'
import { useLibrary } from '../../store/library'
import { Wizard } from './Wizard'
import { runWizard } from './wizardTestkit'

const HINT = 'To save straight into a folder you choose, open Linkr in Chrome or Edge.'
let blobs: Blob[]
let names: string[]

beforeEach(async () => {
  await clear()
  act(() => useLibrary.getState().load(emptyCollection()))
  blobs = []
  names = []
  vi.stubGlobal('URL', { createObjectURL: (b: Blob) => (blobs.push(b), 'blob:x'), revokeObjectURL: () => {} })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download)
  })
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await closeSession()
})

describe('new library without File System Access', () => {
  it('shows the folder hint, and says it downloads', async () => {
    const user = userEvent.setup()
    render(<Wizard kind="file" fresh onDone={() => {}} />)
    expect(screen.getByText(HINT)).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Start an empty library' }))
    expect(screen.getByRole('status')).toHaveTextContent('New library: linkr.yaml downloads now, and again each time you save. Your browser asks where if it’s set to.')
  })

  it('finishing downloads one linkr.yaml, makes a file source, and a later save downloads again', async () => {
    const user = userEvent.setup()
    render(<Wizard kind="file" fresh onDone={() => {}} />)
    await user.click(screen.getByRole('button', { name: 'Start an empty library' }))
    expect(names).toEqual([])
    await runWizard(user, document.body)
    await waitFor(() => expect(activeSource()?.kind).toBe('file'))
    expect(activeSource()?.name).toBe('linkr.yaml')
    expect(names).toEqual(['linkr.yaml'])
    expect(blobs).toHaveLength(1)
    expect(useLibrary.getState().status).not.toBe('error')
    act(() => useLibrary.getState().edit((d) => void (d.title = 'x')))
    await saveNow()
    expect(names).toEqual(['linkr.yaml', 'linkr.yaml'])
  })
})

describe('with File System Access', () => {
  it('shows no folder hint', async () => {
    vi.stubGlobal('showOpenFilePicker', vi.fn())
    render(<Wizard kind="file" fresh onDone={() => {}} />)
    expect(screen.queryByText(HINT)).toBeNull()
  })
})
