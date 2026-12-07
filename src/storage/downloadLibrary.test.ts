import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act } from '@testing-library/react'
import { clear, set } from 'idb-keyval'
import { emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { remember } from './connect'
import { COPY_LOST } from './messages'
import { closeSession, openSource, saveNow } from './sync'
import { coll, link, titles, yaml } from './testkit'
import type { SourceConfig } from './types'

let names: string[]
const cfg: SourceConfig = { id: 'dl1', name: 'linkr.yaml', kind: 'file' }
const status = () => useLibrary.getState()
const lk = (t: string) => ({ ...link('l_aaaaaaa1', t), url: 'https://a.example/' })
const mine = coll(lk('Mine'))

beforeEach(async () => {
  await clear()
  act(() => useLibrary.getState().load(emptyCollection()))
  names = []
  URL.createObjectURL = () => 'blob:x'
  URL.revokeObjectURL = () => {}
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
    names.push(this.download)
  })
})
afterEach(async () => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  await closeSession()
})

describe('reopening a download-on-save library', () => {
  it('clean cache: shows the cached copy, saved, no download', async () => {
    await remember(cfg)
    await set('cache:dl1', { text: yaml(mine), version: null })
    await openSource(cfg)
    expect(titles()).toEqual(['Mine'])
    expect(status().status).toBe('saved')
    expect(names).toEqual([])
  })

  it('dirty cache: stays unsaved, and the next save downloads the edits', async () => {
    await remember(cfg)
    await set('cache:dl1', { text: yaml(coll(lk('Edited'))), version: null, dirty: true, base: yaml(mine) })
    await openSource(cfg)
    expect(titles()).toEqual(['Edited'])
    expect(status().status).toBe('unsaved')
    expect(status().statusMessage).toMatch(/Save to download/)
    await saveNow()
    expect(names).toEqual(['linkr.yaml'])
  })

  it('missing cache: an error, never an empty "saved" library', async () => {
    await remember(cfg)
    await openSource(cfg)
    expect(status().status).toBe('error')
    expect(status().statusMessage).toBe(COPY_LOST)
  })

  it('unreadable cache: an error, never an empty "saved" library', async () => {
    await remember(cfg)
    await set('cache:dl1', { text: 'a: [unclosed', version: null })
    await openSource(cfg)
    expect(status().status).toBe('error')
    expect(status().statusMessage).toContain(COPY_LOST)
  })

  it('with File System Access and no handle it still errors as before', async () => {
    vi.stubGlobal('showOpenFilePicker', vi.fn())
    await remember(cfg)
    await set('cache:dl1', { text: yaml(mine), version: null })
    await openSource(cfg)
    expect(status().status).toBe('error')
    expect(status().statusMessage).toBe('Use the file picker')
  })
})
