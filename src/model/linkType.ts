import { allTypes, effectiveType } from './detect'
import type { Link, Settings } from './types'

/** The link's type id (explicit, else detected from its host); '' when none. The map lives in detect.ts. */
export function linkType(link: Link, settings: Settings): string {
  return effectiveType(link, settings) ?? ''
}

/** Display name of a type id: from the type list, else the id capitalized. */
export function typeName(id: string, settings: Settings): string {
  return allTypes(settings).find((t) => t.id === id)?.name ?? id.charAt(0).toUpperCase() + id.slice(1)
}
