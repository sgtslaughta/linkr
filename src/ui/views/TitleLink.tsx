import type { FocusEvent, MouseEvent } from 'react'
import type { Link } from '../../model/types'
import { isSafeUrl } from '../../model/url'
import { Tooltip } from '../tooltip/Tooltip'

interface Props {
  link: Link
  className: string
  /** useRowPointer().title */
  handlers: { onFocus(e: FocusEvent): void; onClick(e: MouseEvent): void }
}

/**
 * The row's title as a real link: a click opens it in a new tab (the rest of the row only selects).
 * Only safe urls get an href. Not a Tab stop: the list moves with j/k and Enter opens; never dragged
 * natively, so dnd-kit keeps the row drag.
 */
export function TitleLink({ link: l, className, handlers }: Props) {
  return (
    <Tooltip label={`Open ${l.title} in a new tab`}>
      <a
        className={`${className} title-link`}
        href={isSafeUrl(l.url) ? l.url : undefined}
        target="_blank"
        rel="noopener noreferrer"
        tabIndex={-1}
        draggable={false}
        {...handlers}
      >
        {l.title}
      </a>
    </Tooltip>
  )
}
