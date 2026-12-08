import type { MouseEventHandler } from 'react'

/**
 * Props for a button that is off for a reason: aria-disabled instead of `disabled`, so it stays focusable
 * and its tooltip can say why (a disabled button can't be focused, so a keyboard user never sees the reason).
 * Styled like :disabled (forms.css).
 */
export const gate = (off: boolean, onClick?: MouseEventHandler) => ({
  'aria-disabled': off || undefined,
  onClick: off ? undefined : onClick,
})
