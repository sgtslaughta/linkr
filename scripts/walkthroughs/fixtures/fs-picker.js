// Walkthrough stand-in for the browser's file picker (headless Chromium shows none): the picked "linkr.yaml" is a
// file in the origin-private file system, never on disk. Write permission behaves like a real file's: granted once
// asked, and asked again after a reload ("Allow saving").
;(() => {
  const YAML = 'groups:\n  - name: Team\n    links:\n      - title: Example handbook\n        url: https://example.org/handbook\n      - title: Example status page\n        url: https://example.com/status\n'
  const file = async () => {
    const dir = await navigator.storage.getDirectory()
    let h
    try {
      h = await dir.getFileHandle('linkr.yaml')
    } catch {
      h = await dir.getFileHandle('linkr.yaml', { create: true })
      const w = await h.createWritable()
      await w.write(YAML)
      await w.close()
    }
    return h
  }
  localStorage.setItem('linkr:tour', JSON.stringify({ status: 'skipped' })) // the first-run tour would cover the end state
  let granted = false
  const P = FileSystemHandle.prototype
  P.queryPermission = async () => (granted ? 'granted' : 'prompt')
  P.requestPermission = async () => ((granted = true), 'granted')
  window.showOpenFilePicker = async () => ((granted = true), [await file()])
  window.showSaveFilePicker = async () => ((granted = true), file())
})()
