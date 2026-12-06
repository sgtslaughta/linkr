// Generates src/icons/logoIndex.json: the site labels that have a square full-colour logo in
// @iconify-json/logos, so auto icons can pick one without loading the 9 MB logos chunk.
//   node scripts/gen-logo-index.mjs           write the index
//   (src/icons/logoIndex.test.ts fails when the index no longer matches the installed package)
import { readFileSync, writeFileSync } from 'node:fs'

const CDN = /jsdelivr|unpkg|cdnjs|skypack|gstatic|googleapis/

/**
 * label -> icon name. '' means `<label>-icon`, '=' means `<label>` itself (keeps the file small).
 * @param {{ icons: Record<string, { width?: number; height?: number }>; width?: number; height?: number }} data
 */
export function buildLogoIndex(data) {
  /** @param {string} n */
  const own = (n) => Object.hasOwn(data.icons, n)
  /** @param {string} n */
  const square = (n) => {
    const i = data.icons[n]
    const w = i.width ?? data.width ?? 16
    const h = i.height ?? data.height ?? 16
    return Math.max(w, h) / Math.min(w, h) <= 1.5 // wordmarks are too wide for a square slot
  }
  /** @type {Record<string, string>} */
  const out = {}
  const labels = new Set(Object.keys(data.icons).map((n) => n.replace(/-icon$/, '')))
  for (const l of [...labels].sort()) {
    if (CDN.test(l)) continue // keeps CDN names out of the bundle, so the airgap guard (check:offline) stays strict
    if (own(`${l}-icon`) && square(`${l}-icon`)) out[l] = ''
    else if (own(l) && square(l)) out[l] = '='
  }
  return out
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const data = JSON.parse(readFileSync('node_modules/@iconify-json/logos/icons.json', 'utf8'))
  const index = buildLogoIndex(data)
  writeFileSync('src/icons/logoIndex.json', JSON.stringify(index) + '\n')
  console.log(`logoIndex.json: ${Object.keys(index).length} labels`)
}
