/**
 * A surface that is replaced by a dialog (Settings → Export…) can say where focus should go when that dialog closes
 * and the control that opened it is gone. The next Dialog to open takes the offer; it is used only when its own
 * opener no longer exists.
 */
let offered: (() => HTMLElement | null) | null = null

export const offerReturnFocus = (to: () => HTMLElement | null): void => void (offered = to)

export function takeReturnFocus(): (() => HTMLElement | null) | null {
  const o = offered
  offered = null
  return o
}

export const clearReturnFocus = (): void => void (offered = null)
