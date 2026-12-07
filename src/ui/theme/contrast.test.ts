// Mirrors tokens.css (--bad, --on-bad, grounds, --bad-hover: 85% toward #000, the .btn.danger hover in trash.css).
// Vitest does not load CSS sources, so keep these in step by hand.
const BAD = '#e4002b'
const ON_BAD = '#ffffff'
const HOVER = { p: 0.85, toward: '#000000' }

// WCAG 2.x relative luminance and contrast ratio.
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))
const lum = ([r, g, b]: number[]) => {
  const lin = (c: number) => ((c /= 255) <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b)
}
const ratio = (a: number[], b: number[]) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}
/** color-mix(in srgb, a p%, b) */
const mix = (a: number[], p: number, b: number[]) => a.map((c, i) => Math.round(c * p + b[i] * (1 - p)))

test('destructive buttons keep 4.5:1 text, at rest and on hover', () => {
  const [bad, on] = [rgb(BAD), rgb(ON_BAD)]
  expect(ratio(on, bad)).toBeCloseTo(4.85, 1)
  expect(ratio(on, mix(bad, HOVER.p, rgb(HOVER.toward)))).toBeGreaterThanOrEqual(4.5)
  // the old mix toward --fg (#f2f2f2) failed in dark mode
  expect(ratio(on, mix(bad, 0.85, rgb('#f2f2f2')))).toBeLessThan(4.5)
})

test('red outline keeps 3:1 against both grounds', () => {
  const bad = rgb(BAD)
  for (const bg of [rgb('#0e0e0e'), rgb('#f7f7f5')]) expect(ratio(bad, bg)).toBeGreaterThanOrEqual(3)
})
