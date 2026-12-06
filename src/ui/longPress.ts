import { useEffect, useRef, type MouseEvent, type PointerEvent } from 'react'

/** Touch long-press (500 ms) handlers. Suppresses the native context menu while pressing. */
export function useLongPress(onFire?: () => void) {
  const timer = useRef(0)
  const clear = () => {
    clearTimeout(timer.current)
    timer.current = 0
  }
  useEffect(() => {
    const t = timer
    return () => clearTimeout(t.current)
  }, [])
  if (!onFire) return {}
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.pointerType === 'touch') timer.current = window.setTimeout(onFire, 500)
    },
    onPointerUp: clear,
    onPointerCancel: clear,
    onPointerLeave: clear,
    onContextMenu: (e: MouseEvent) => timer.current && e.preventDefault(),
  }
}
