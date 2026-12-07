import { edits } from './surfaces.edit'
import { library } from './surfaces.library'
import { look } from './surfaces.look'
import { sync } from './surfaces.sync'
import { tooltips } from './surfaces.tooltip'
import type { Surface } from './types'

export type { Surface }

/**
 * Every screen worth a screenshot, by id. scripts/surfaces.txt lists the same ids (a test keeps them equal).
 * Setups drive the real UI of the demo library; they throw when a control is missing.
 */
export const SURFACES: Record<string, Surface> = Object.fromEntries([...library, ...edits, ...sync, ...look, ...tooltips].map((s) => [s.id, s]))
