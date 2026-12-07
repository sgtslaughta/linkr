import type { ReactElement } from 'react'
import { tipFor } from '../../help/tips'
import { useLibrary } from '../../store/library'
import { Tooltip } from './Tooltip'
import type { Side } from './place'

interface Props {
  /** Registry id in help/tips.ts. */
  id: string
  /** Replaces the registry label when the copy depends on state (e.g. a disabled reason). */
  label?: string
  side?: Side
  children: ReactElement
}

/** <Tooltip> from the registry; re-renders when the user rebinds shortcuts. */
export function Tip({ id, label, side, children }: Props) {
  const shortcuts = useLibrary((s) => s.collection.settings.shortcuts)
  const t = tipFor(id, shortcuts)
  return (
    <Tooltip label={label ?? t.label} shortcut={t.shortcut} side={side}>
      {children}
    </Tooltip>
  )
}
