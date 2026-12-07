import { collectLinks } from '../model/tree'
import type { Group } from '../model/types'

/** Every displayed count: "10,000", never "10000". */
export const formatCount = (n: number) => n.toLocaleString()

/** A group's live links: `direct` in the group itself (what "this group" means everywhere), `total` with its subgroups. */
export function groupCounts(g: Group): { direct: number; total: number } {
  return { direct: collectLinks(g, false).length, total: collectLinks(g, true).length }
}
