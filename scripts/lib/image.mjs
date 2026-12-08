// ImageMagick helpers for the help media: GIF encoding, posters, PNG optimization. Needs `magick` or `convert`.
import { execFileSync } from 'node:child_process'
import { renameSync, rmSync, statSync } from 'node:fs'
import { join } from 'node:path'

export const MAX_W = 720 // GIF width cap, px
export const MAX_KB = 600 // per GIF
const STEP_CS = 10 // GIF delays are centiseconds, rounded to whole 1/10 s: regenerating gives the same bytes

export const tool = ['magick', 'convert'].find((t) => {
  try {
    execFileSync(t, ['-version'], { stdio: 'ignore' })
    return true
  } catch {
    return false
  }
})
/** Run an ImageMagick command: `sub` is '' (convert), 'identify' or 'compare'. */
const run = (sub, args) => {
  if (!tool) throw new Error('ImageMagick (magick or convert) is needed for the help media')
  const [cmd, pre] = tool === 'magick' ? ['magick', sub ? [sub] : []] : [sub || 'convert', []]
  return execFileSync(cmd, [...pre, ...args], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'pipe'] })
}
const im = (args) => run('', args)
export const kb = (file) => statSync(file).size / 1024
/** [width, height] of an image (the first frame of a GIF). */
export const size = (file) => run('identify', ['-format', '%w %h\n', `${file}[0]`]).trim().split('\n')[0].split(' ').map(Number)

/** Put each frame's caption band (scripts/lib/record.mjs: bands[frame.say]) under it. Returns new frames, in `dir`. */
export function caption(frames, bands, dir) {
  return frames.map((f, i) => {
    const file = join(dir, `c${String(i).padStart(4, '0')}.png`)
    im([f.file, bands[f.say], '-append', file])
    return { ...f, file }
  })
}

/**
 * Frames ({ file, at } ms) to a looping GIF ≤ MAX_KB: each frame shows until the next; the last holds 2 s.
 * Tries fewer colours, then narrower, until it fits. Returns { width, colors, kb } or throws.
 */
export function encodeGif(frames, out) {
  const cs = frames.map((f, i) => STEP_CS * Math.max(1, Math.round(((frames[i + 1]?.at ?? f.at + 2000) - f.at) / (10 * STEP_CS))))
  const seq = frames.flatMap((f, i) => ['-delay', String(cs[i]), f.file])
  const palette = `${out}.palette.png`
  try {
    for (const [width, colors] of [[MAX_W, 128], [MAX_W, 96], [MAX_W, 64], [640, 64], [560, 48]]) {
      // One palette for every frame: unchanged pixels stay identical, so OptimizeTransparency can drop them.
      // columns of 16 frames: one long strip would pass ImageMagick's 32k px limit
      const cols = Array.from({ length: Math.ceil(frames.length / 16) }, (_, c) => ['(', ...frames.slice(c * 16, c * 16 + 16).map((f) => f.file), '-resize', `${width}x>`, '-append', ')'])
      im([...cols.flat(), '+append', '-dither', 'None', '-colors', String(colors), '-unique-colors', palette])
      im([...seq, '-resize', `${width}x>`, '-dither', 'None', '-remap', palette, '-layers', 'OptimizePlus', '-layers', 'OptimizeTransparency', '-loop', '0', out])
      if (kb(out) <= MAX_KB) return { width, colors, kb: kb(out) }
    }
  } finally {
    rmSync(palette, { force: true })
  }
  throw new Error(`${out} is ${Math.round(kb(out))} KB, over ${MAX_KB} KB: shorten the walkthrough`)
}

/** A GIF's still poster: its first frame, with the GIF's own palette (the same pixels the animation starts on). */
export const posterOf = (gif, out) => im([`${gif}[0]`, '-strip', `PNG8:${out}`])

/**
 * Optimize a PNG in place: strip metadata, resize to `width` if given, and keep a 256-colour palette when it is
 * visually lossless (RMSE under 1%), else truecolour.
 */
export function optimizePng(file, width) {
  const resize = width ? ['-resize', `${width}x>`] : []
  const full = `${file}.full.png`
  const pal = `${file}.pal.png`
  im([file, ...resize, '-strip', full])
  im([full, '-dither', 'None', '-colors', '256', '-strip', `PNG8:${pal}`])
  let rmse = 1
  try {
    run('compare', ['-metric', 'RMSE', full, pal, 'null:'])
    rmse = 0
  } catch (e) {
    // `compare` exits 1 when the images differ and prints "abs (normalized)" on stderr
    rmse = Number(/\(([\d.e-]+)\)/.exec(String(e.stderr))?.[1] ?? 1)
  }
  const keep = rmse < 0.01 && kb(pal) < kb(full) ? pal : full
  renameSync(keep, file)
  rmSync(full, { force: true })
  rmSync(pal, { force: true })
  return { palette: keep === pal, rmse }
}
