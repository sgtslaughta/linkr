import { useState, type ChangeEvent, type KeyboardEvent } from 'react'

/**
 * A text field that writes once: typing edits a draft, Enter or leaving the field commits it when valid.
 * An invalid draft shows `bad` and is dropped on leaving; the store never sees it.
 */
export function useDraft(value: string, valid: (v: string) => boolean, commit: (v: string) => void) {
  const [draft, setDraft] = useState<string | null>(null)
  const done = () => {
    if (draft !== null && draft !== value && valid(draft)) commit(draft)
    setDraft(null)
  }
  return {
    bad: draft !== null && draft !== '' && !valid(draft),
    props: {
      value: draft ?? value,
      onChange: (e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value),
      onBlur: done,
      onKeyDown: (e: KeyboardEvent) => e.key === 'Enter' && done(),
    },
  }
}
