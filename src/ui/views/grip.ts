import type { KeyboardEvent, MouseEvent } from 'react'
import { toast } from '../kit/toast'
import { readOnlyWhy } from '../useExternalDrop'

/** A read-only library has no drag (dnd-kit is off): the grip says why instead of doing nothing. */
export const readOnlyGrip = {
  onMouseDown: (e: MouseEvent) => (e.preventDefault(), e.stopPropagation(), toast(readOnlyWhy())),
  onKeyDown: (e: KeyboardEvent) => {
    if (e.key !== ' ' && e.key !== 'Enter') return
    e.preventDefault()
    e.stopPropagation()
    toast(readOnlyWhy())
  },
}
