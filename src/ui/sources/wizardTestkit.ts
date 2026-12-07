/** Test helpers for the setup wizard (test-only; nothing in the app imports this). */
import { waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { expect } from 'vitest'

const NEXT = /^(Continue|Save library here|Open library)$/
const FINISH = /^(Save library here|Open library)$/

/** The enabled Continue (or Finish) button, once it is enabled (Check runs first). */
export const nextButton = (dlg: HTMLElement) =>
  waitFor(() => {
    const b = within(dlg).getByRole('button', { name: NEXT })
    expect((b as HTMLButtonElement).disabled).toBe(false)
    return b
  })

/** From Welcome: choose Local or Remote, then the storage kind, then Continue to Connect. */
export async function startAt(user: UserEvent, dlg: HTMLElement, where: 'Local' | 'Remote', kind: string) {
  await user.click(within(dlg).getByRole('button', { name: new RegExp(`^${where}`) }))
  await user.click(within(dlg).getAllByRole('radio').find((r) => r.querySelector('.ch-t')?.textContent === kind)!)
  await user.click(within(dlg).getByRole('button', { name: 'Continue' }))
}

/** Continue up to the last step; returns its (enabled) Finish button, not pressed. */
export async function toFinish(user: UserEvent, dlg: HTMLElement) {
  for (let i = 0; i < 6; i++) {
    const b = await nextButton(dlg)
    if (FINISH.test(b.textContent ?? '')) return b
    await user.click(b)
  }
  throw new Error('The wizard never reached Finish')
}

/** Continue through every remaining step and press Finish. */
export async function runWizard(user: UserEvent, dlg: HTMLElement) {
  for (let i = 0; i < 6; i++) {
    const b = await nextButton(dlg)
    const last = FINISH.test(b.textContent ?? '')
    await user.click(b)
    if (last) return
  }
  throw new Error('The wizard never reached Finish')
}
