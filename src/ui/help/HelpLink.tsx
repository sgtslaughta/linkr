import type { ReactNode } from 'react'
import { CircleHelp } from 'lucide-react'
import { HELP_TOPICS } from '../../help/topics'
import { useUi } from '../../store/ui'
import { Tooltip } from '../tooltip/Tooltip'

/** A small "?" that opens the help panel on a topic. With children it reads as a text link with the "?" before it. */
export function HelpLink({ topic, children, tour }: { topic: string; children?: ReactNode; tour?: string }) {
  const label = `Help: ${typeof children === 'string' ? children : (HELP_TOPICS.find((t) => t.id === topic)?.title ?? topic)}` // contains any visible text (WCAG 2.5.3)
  return (
    <Tooltip label={label}>
      <button
        type="button"
        className={children ? 'btn help-link' : 'btn icon help-link'}
        aria-label={label}
        data-tour={tour}
        title={label}
        onClick={() => useUi.getState().openHelp(topic)}
      >
        <CircleHelp size={16} strokeWidth={1.5} aria-hidden />
        {children}
      </button>
    </Tooltip>
  )
}
