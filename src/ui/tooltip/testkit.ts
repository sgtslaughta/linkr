import { act, fireEvent, waitFor } from '@testing-library/react'
import { expect } from 'vitest'
import type { UserEvent } from '@testing-library/user-event'
import { TIP_ID } from './tipNode'

/** The tooltip text after hovering `el` (real timers: waits out the 500 ms delay). For text fields, which don't open on focus. */
export async function hoverTip(user: UserEvent, el: HTMLElement): Promise<string> {
  await user.hover(el)
  // The shared node is shown for this anchor once the anchor points at it.
  await waitFor(() => expect(el.getAttribute('aria-describedby') ?? '').toContain(TIP_ID))
  const t = document.getElementById(TIP_ID)!
  const kbd = t.querySelector('kbd')?.textContent
  return `${t.firstChild?.textContent ?? ''}${kbd ? ` (${kbd})` : ''}`
}

/**
 * The tooltip an anchor shows on keyboard focus (label plus any shortcut), or null when it shows none
 * (disabled anchors can't take focus). Blurs the anchor afterwards.
 */
export function tipText(el: HTMLElement): string | null {
  fireEvent.keyDown(document.body, { key: 'Tab' }) // keyboard modality: tooltips open on keyboard focus only
  act(() => el.focus())
  const t = document.getElementById(TIP_ID)
  const kbd = t?.querySelector('kbd')?.textContent
  const text = t && !t.hidden ? `${t.firstChild?.textContent ?? ''}${kbd ? ` (${kbd})` : ''}` : null
  act(() => el.blur())
  return text
}
