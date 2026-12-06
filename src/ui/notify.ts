// ponytail: stopgap toast until src/ui/kit/toast lands; then point callers there and delete this file.
let timer = 0

/** Show a short message in a live region pinned to the bottom of the screen. */
export function notify(message: string) {
  let el = document.getElementById('toast')
  if (!el) {
    el = Object.assign(document.createElement('div'), { id: 'toast', className: 'toast' })
    el.setAttribute('role', 'status')
    document.body.append(el)
  }
  el.textContent = message
  clearTimeout(timer)
  timer = window.setTimeout(() => el.replaceChildren(), 4000)
}
