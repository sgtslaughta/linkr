const FOCUSABLE = 'a[href], button:not(:disabled), input:not(:disabled):not([type=hidden]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

/**
 * Where focus goes when a prompt hides itself (WCAG 2.4.3): the next control after it in its container, else the one
 * before it (an empty state's buttons), else the container's heading. Call before the prompt unmounts.
 */
export function focusAfterHide(tip: HTMLElement) {
  const box = tip.closest<HTMLElement>('dialog, [role=dialog], .modal') ?? tip.parentElement ?? document.body
  const others = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !tip.contains(el) && !el.closest('[hidden], [inert]'))
  const after = others.find((el) => tip.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
  const before = others.filter((el) => tip.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).at(-1)
  const heading = box.querySelector<HTMLElement>('h1, h2, h3')
  heading?.setAttribute('tabindex', '-1')
  ;(after ?? before ?? heading)?.focus()
}
