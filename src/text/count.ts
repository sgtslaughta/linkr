import { collectLinks } from '../model/tree'
import { plural } from './plural'
import type { Group } from '../model/types'

/** Every displayed count: "10,000", never "10000". */
export const formatCount = (n: number) => n.toLocaleString()

/** A group's live links: `direct` in the group itself (what "this group" means everywhere), `total` with its subgroups. */
export function groupCounts(g: Group): { direct: number; total: number } {
  return { direct: collectLinks(g, false).length, total: collectLinks(g, true).length }
}

/** "10 links · 5 in subgroups": the group's own count, its subgroups' only when there are any. */
export function countLine({ direct, total }: { direct: number; total: number }): string {
  return plural(direct, 'link') + (total > direct ? ` · ${formatCount(total - direct)} in subgroups` : '')
}
