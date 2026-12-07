const CONTROLS = 'button, [role=button], [role=tab], [role=switch], [role=radio], input[type=range], select'
const FIELDS = 'input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, select'

const start = (el: Element) => el.outerHTML.slice(0, 90)

function labelled(el: Element): boolean {
  if (el.getAttribute('aria-label')?.trim() || el.getAttribute('aria-labelledby')) return true
  if (el.closest('label')?.textContent?.trim()) return true
  const id = el.getAttribute('id')
  return !!id && [...document.querySelectorAll('label[for]')].some((l) => l.getAttribute('for') === id && l.textContent?.trim())
}

/** The accessible name, close enough for an audit: aria-label(ledby), visible text, alt text or an associated label. */
function named(el: Element): boolean {
  if (labelled(el) || el.textContent?.trim()) return true
  return [...el.querySelectorAll('img[alt]')].some((i) => i.getAttribute('alt')?.trim())
}

/**
 * Problems in the controls under `root`; [] = pass. A control passes when named, and tooltipped
 * (`data-tipped`, set by <Tooltip>; the shared tip node only points at its anchor while shown) unless it is
 * in a list row (role=option, treeitem) or carries `data-tip="none"` (buttons with visible text only: dialog
 * footers, toast and empty-state actions, help result rows; the audit cannot tell which, a reviewer must). Hidden subtrees are skipped.
 */
export function auditControls(root: HTMLElement): string[] {
  const out: string[] = []
  const live = (el: Element) => !el.closest('[hidden], [inert], [aria-hidden=true]')
  for (const el of root.querySelectorAll(CONTROLS)) {
    if (!live(el)) continue
    if (!named(el)) out.push(`no accessible name (add aria-label): ${start(el)}`)
    else if (el.matches('button, [role=button]') && !el.textContent?.trim() && !el.getAttribute('aria-label') && !el.getAttribute('aria-labelledby'))
      out.push(`icon-only control needs aria-label: ${start(el)}`)
    if (el.getAttribute('data-tip') === 'none') {
      if (!el.textContent?.trim()) out.push(`data-tip="none" is for buttons with visible text: ${start(el)}`)
      continue
    }
    if (el.closest('[role=option], [role=treeitem]')) continue
    if (!el.hasAttribute('data-tipped')) out.push(`no tooltip: ${start(el)}`)
  }
  for (const el of root.querySelectorAll(FIELDS)) {
    if (live(el) && !labelled(el)) out.push(`field without a label or aria-label: ${start(el)}`)
  }
  return out
}
