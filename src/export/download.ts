export function exportFileName(ext: 'html' | 'yaml' | 'json', now: Date): string {
  return `linkr-${now.toISOString().slice(0, 10)}.${ext}`
}

export function downloadText(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}
