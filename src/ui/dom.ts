/** Text fields, editable regions and CodeMirror take their own keys, pastes and drops. */
export const isTextTarget = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement &&
  (t.isContentEditable || !!t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .cm-editor'))

/** Inside the onboarding tour card: it keeps its own keys. */
export const inTour = (t: EventTarget | null): boolean => t instanceof Element && !!t.closest('[data-tour-card]')

/** The group id of a focused nav item, if any. */
export const navGroup = (t: EventTarget | null) => (t instanceof HTMLElement && t.dataset.groupId) || null

/** The list (or nothing) has focus: Enter and Delete act on the selected link, not a focused control. */
export const listOrBody = (t: EventTarget | null): boolean =>
  t === document.body || (t instanceof HTMLElement && ['listbox', 'grid'].includes(t.getAttribute('role') ?? ''))
