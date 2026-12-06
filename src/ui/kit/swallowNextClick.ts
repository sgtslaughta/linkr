/**
 * Light dismiss: swallow the click that ends the current press, like a native menu does. Call it from
 * the dismissing pointerdown. It disarms on the next press (pointerdown) or key, never on a timer: after
 * a touch, the click can arrive several ms after pointerup. Returns a disarm function.
 */
export function swallowNextClick(): () => void {
  const swallow = (e: Event) => {
    e.stopPropagation()
    e.preventDefault()
    disarm()
  }
  const disarm = () => {
    document.removeEventListener('click', swallow, true)
    document.removeEventListener('pointerdown', disarm, true)
    document.removeEventListener('keydown', disarm, true)
  }
  document.addEventListener('click', swallow, true)
  // registered after the current press is dispatched, so it only sees the next one
  setTimeout(() => {
    document.addEventListener('pointerdown', disarm, true)
    document.addEventListener('keydown', disarm, true)
  }, 0)
  return disarm
}
