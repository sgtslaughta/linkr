import { useState, type ChangeEvent, type KeyboardEvent } from 'react'

/**
 * A text field that writes once: typing edits a draft, Enter or leaving the field commits it when valid.
 * An invalid draft shows `bad` and is dropped on leaving; the store never sees it.
 * `late`: stay quiet while typing; leaving with an invalid draft keeps it and flags it, then the flag stays live.
 */
export function useDraft(value: string, valid: (v: string) => boolean, commit: (v: string) => void, late = false) {
  const [draft, setDraft] = useState<string | null>(null)
  const [tried, setTried] = useState(false)
  const done = () => {
    if (late && draft && !valid(draft)) return setTried(true)
    setTried(false)
    if (draft !== null && draft !== value && valid(draft)) commit(draft)
    setDraft(null)
  }
  return {
    bad: draft !== null && draft !== '' && !valid(draft) && (!late || tried),
    props: {
      value: draft ?? value,
      onChange: (e: ChangeEvent<HTMLInputElement>) => setDraft(e.target.value),
      onBlur: done,
      onKeyDown: (e: KeyboardEvent) => e.key === 'Enter' && done(),
    },
  }
}
