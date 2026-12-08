import { create } from 'zustand'

/** Open modal <dialog>s, topmost last. Lets the Toaster portal into the top layer. */
export const useModalStack = create<{ stack: HTMLDialogElement[] }>(() => ({ stack: [] }))

export function pushModal(el: HTMLDialogElement) {
  useModalStack.setState((s) => ({ stack: [...s.stack, el] }))
  return () => useModalStack.setState((s) => ({ stack: s.stack.filter((d) => d !== el) }))
}
