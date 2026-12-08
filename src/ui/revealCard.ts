import { useEffect } from 'react'
import type { Id } from '../model/types'

/** The sheet leaves the list room beside it from here up; below, a scrim dims the app and phones cover it whole. */
const WIDE = '(min-width: 1280px)'
const REDUCED = '(prefers-reduced-motion: reduce)'

/** Bring the edited card into view if the open sheet covers it or it is off screen (wide windows only). */
export function revealBesideSheet(linkId: Id): void {
  if (!window.matchMedia?.(WIDE).matches) return
  const card = document.getElementById(`row-${linkId}`) ?? document.querySelector<HTMLElement>(`[id^="row-b"][id$="-${linkId}"]`)
  const sheet = document.querySelector('.sheet')
  if (!card || !sheet) return
  const c = card.getBoundingClientRect()
  const s = sheet.getBoundingClientRect()
  const covered = c.right > s.left && c.left < s.right
  const off = c.top < 0 || c.bottom > window.innerHeight
  if (!covered && !off) return
  card.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: window.matchMedia?.(REDUCED).matches ? 'auto' : 'smooth' })
}

/** On opening the edit sheet for `linkId`. */
export function useRevealEdited(linkId: Id | undefined): void {
  useEffect(() => {
    if (linkId) revealBesideSheet(linkId)
  }, [linkId])
}
