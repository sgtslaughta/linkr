// Recording only: the help panel is 80px narrower, so the whole panel fits the GIF's crop window (850 wide keeps the UI text readable).
document.addEventListener('DOMContentLoaded', () => {
  const s = document.createElement('style')
  s.textContent = '.modal.help-panel { width: 820px !important; }'
  document.head.append(s)
})
