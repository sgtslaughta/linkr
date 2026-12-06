/** Text fields, editable regions and CodeMirror take their own keys, pastes and drops. */
export const isTextTarget = (t: EventTarget | null): boolean =>
  t instanceof HTMLElement &&
  (t.isContentEditable || !!t.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), .cm-editor'))

/** The group id of a focused nav item, if any. */
export const navGroup = (t: EventTarget | null) => (t instanceof HTMLElement && t.dataset.groupId) || null
