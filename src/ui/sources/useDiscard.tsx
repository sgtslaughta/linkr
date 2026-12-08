import { useRef, useState } from 'react'
import { Confirm } from '../kit/Confirm'

/** Leaving a touched wizard asks first: `guard(leave)` runs `leave` now, or after "Discard". */
export function useDiscard() {
  const touched = useRef(false)
  const [pending, setPending] = useState<(() => void) | null>(null)
  const guard = (leave: () => void) => (touched.current ? setPending(() => leave) : leave())
  const confirm = pending && (
    <Confirm
      title="Discard this source?"
      message="What you entered for this source is not saved."
      confirm="Discard"
      confirmTitle="Close the setup and forget what you entered"
      danger
      onConfirm={() => {
        touched.current = false
        pending()
      }}
      onClose={() => setPending(null)}
    />
  )
  const reset = () => void (touched.current = false)
  return { touched, guard, confirm, reset }
}
