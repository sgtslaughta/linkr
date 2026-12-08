import { useSources } from '../storage/connect'
import { SAMPLE } from '../sample'
import type { SourceConfig } from '../storage/types'
import { useLibrary, type SaveStatus } from '../store/library'
import type { Collection, Id } from '../model/types'
import type { Surface } from './types'

export const lib = () => useLibrary.getState()

export const BOTH: Surface['viewports'] = ['desktop', 'mobile']
export const MOBILE: Surface['viewports'] = ['mobile']
export const def = (id: string, viewports: Surface['viewports'], setup: Surface['setup']): Surface => ({ id, viewports, setup })

/** Sample ids (see src/sample.ts). */
export const G = { pinned: 'g_00000001', dev: 'g_00000002', rust: 'g_00000003', frontend: 'g_00000004' } as const
export const L = { rustStd: 'l_00000002', github: 'l_00000001' } as const

/** Show a group (and a link in it). */
export const show = (groupId: Id | null, linkId: Id | null = null) => lib().select({ groupId, linkId })

/** Edit the loaded library in one step. */
export const edit = (recipe: (c: Collection) => void) => lib().edit(recipe)

export const fresh = (): Collection => structuredClone(SAMPLE)

/** A chosen source, in memory only (nothing is stored or fetched): the sync chip, banners and the dialogs that need a source. */
export function fakeSource(status: SaveStatus = 'saved', message = '', extra: Partial<SourceConfig> = {}): void {
  const cfg = { id: 's_demo', name: 'Team links', kind: 'idb', ...extra } as SourceConfig
  useSources.setState({ ready: true, sources: [cfg], activeId: cfg.id, sample: false })
  lib().setStatus(status, message)
}
