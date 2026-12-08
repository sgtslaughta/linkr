import { alphaOf, hexToHsv, hsvToHex, parseHex, toHex, toRgba } from './colorMath'

test('alphaOf: rgba() and hex8 alpha, else 1; toRgba writes rgba()', () => {
  expect(alphaOf('rgba(0,0,0,0.2)')).toBe(0.2)
  expect(alphaOf('rgb(0 0 0 / 40%)')).toBe(0.4)
  expect(alphaOf('#FF000080')).toBe(0.5)
  expect(alphaOf('#FF0000')).toBe(1)
  expect(alphaOf('rgb(1, 2, 3)')).toBe(1)
  expect(toRgba('#FF8000', 0.25)).toBe('rgba(255, 128, 0, 0.25)')
})

test('parseHex: #RGB, #RRGGBB and #RRGGBBAA (alpha dropped), else null', () => {
  expect(parseHex('#fff')).toEqual({ r: 255, g: 255, b: 255 })
  expect(parseHex('#1F3FFF')).toEqual({ r: 31, g: 63, b: 255 })
  expect(parseHex('#1f3fff80')).toEqual({ r: 31, g: 63, b: 255 })
  expect(parseHex('red')).toBeNull()
  expect(parseHex('#12')).toBeNull()
})

test('toHex: hex and rgb() in both syntaxes become #RRGGBB; anything else is null', () => {
  expect(toHex('#abc')).toBe('#AABBCC')
  expect(toHex('rgb(31, 63, 255)')).toBe('#1F3FFF')
  expect(toHex('rgb(31 63 255 / 0.5)')).toBe('#1F3FFF')
  expect(toHex('rgba(0,0,0,0.2)')).toBe('#000000')
  expect(toHex('')).toBeNull()
  expect(toHex('oklch(0.5 0.1 20)')).toBeNull()
})

test('hsv round-trips through hex', () => {
  expect(hexToHsv('#FF0000')).toEqual({ h: 0, s: 1, v: 1 })
  expect(hsvToHex({ h: 120, s: 1, v: 1 })).toBe('#00FF00')
  expect(hsvToHex({ h: 240, s: 1, v: 0.5 })).toBe('#000080')
  expect(hsvToHex({ h: 0, s: 0, v: 1 })).toBe('#FFFFFF')
  for (const hex of ['#1F3FFF', '#E4002B', '#808080', '#000000', '#F74C00']) expect(hsvToHex(hexToHsv(hex)!)).toBe(hex)
  expect(hexToHsv('nope')).toBeNull()
})

test('hsvToHex clamps out-of-range input; hue wraps', () => {
  expect(hsvToHex({ h: 360, s: 2, v: -1 })).toBe('#000000')
  expect(hsvToHex({ h: 360, s: 1, v: 1 })).toBe('#FF0000')
})
