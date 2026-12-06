type RGBA = [number, number, number, number]

function parse(c: string): RGBA {
  const s = c.trim().toLowerCase()
  let m = /^#([0-9a-f]{3})$/.exec(s)
  if (m) return [...m[1].split('').map((h) => parseInt(h + h, 16)), 1] as RGBA
  m = /^#([0-9a-f]{6})$/.exec(s)
  if (m) return [0, 2, 4].map((i) => parseInt(m![1].slice(i, i + 2), 16)).concat(1) as RGBA
  const r = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)$/.exec(s)
  if (r) return [+r[1], +r[2], +r[3], r[4] === undefined ? 1 : +r[4]]
  throw new Error(`Unsupported colour: ${c}`)
}

export function luminance(c: string): number {
  const [r, g, b] = parse(c).slice(0, 3).map((v) => {
    const x = v / 255
    return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** WCAG contrast ratio; an rgba fg is composited over bg (bg assumed opaque). */
export function contrast(fg: string, bg: string): number {
  const [r, g, b, a] = parse(fg)
  const [br, bgc, bb] = parse(bg)
  const mix = (f: number, k: number) => Math.round(f * a + k * (1 - a))
  const l1 = luminance(`rgb(${mix(r, br)},${mix(g, bgc)},${mix(b, bb)})`)
  const l2 = luminance(bg)
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)
}
