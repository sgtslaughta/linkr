import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { HELP_MEDIA } from './media'
import { HELP_TOPICS } from './topics'
import { PWA_OPTIONS } from '../pwa-options'

// scripts/help-media.json (the manifest) ↔ public/help (the files) ↔ src/help/media.ts (their sizes) ↔ the topics.
interface Entry { id: string; kind: 'png' | 'gif'; surface?: string; walkthrough?: string }
interface Walkthrough { title: string; viewport?: string; crop?: { width: number; height: number }; steps: { say?: string }[] }
const DIR = 'public/help'
const { media } = JSON.parse(readFileSync('scripts/help-media.json', 'utf8')) as { media: Entry[] }
const files = (m: Entry) => (m.kind === 'gif' ? [`${m.id}.gif`, `${m.id}.poster.png`] : [`${m.id}.png`])
const walkthrough = (name: string) => JSON.parse(readFileSync(`scripts/walkthroughs/${name}.json`, 'utf8')) as Walkthrough
const surfaces = readFileSync('scripts/surfaces.txt', 'utf8').split('\n').map((l) => l.split(' ')[0])
const FIG = /^!\[([^\]]*)\]\(help\/(\S+?)(?: "([^"]*)")?\)$/
const figures = HELP_TOPICS.flatMap((t) =>
  t.body.split('\n').flatMap((line, i, lines) => {
    const m = FIG.exec(line.trim())
    return m ? [{ topic: t.id, alt: m[1], file: m[2], caption: m[3], before: lines.slice(0, i) }] : []
  }),
)
/** Pixel size from the file header: PNG IHDR, or the GIF logical screen. */
function dims(file: string): [number, number] {
  const b = readFileSync(`${DIR}/${file}`)
  return file.endsWith('.png') ? [b.readUInt32BE(16), b.readUInt32BE(20)] : [b.readUInt16LE(6), b.readUInt16LE(8)]
}
/** Topics that describe no UI task, so need no picture. */
const NO_PICTURE = ['yaml-schema', 'privacy-security']

describe('help media', () => {
  it('manifest entries are unique and name a surface or a walkthrough that exists', () => {
    expect(new Set(media.map((m) => m.id)).size).toBe(media.length)
    for (const m of media) {
      expect(m.id).toMatch(/^[a-z0-9-]+$/)
      expect(['png', 'gif']).toContain(m.kind)
      if (m.walkthrough) expect(existsSync(`scripts/walkthroughs/${m.walkthrough}.json`), m.id).toBe(true)
      else expect(m.kind === 'png' && surfaces.includes(m.surface!), `${m.id} surface`).toBe(true)
    }
  })

  it('public/help holds exactly the manifest files, and media.ts lists them with their real sizes', () => {
    expect(readdirSync(DIR).sort()).toEqual(media.flatMap(files).sort())
    expect(Object.keys(HELP_MEDIA).sort()).toEqual(media.map((m) => files(m)[0]).sort())
    for (const m of media) {
      const [file, poster] = files(m)
      const info = HELP_MEDIA[file]
      expect(dims(file), file).toEqual([info.width, info.height])
      expect(info.poster, file).toBe(poster)
      if (poster) expect(dims(poster), poster).toEqual([info.width, info.height])
    }
  })

  it('keeps within budget: each GIF ≤ 600 KB and ≤ 720 px wide, all media ≤ 7 MB, precached', () => {
    let total = 0
    for (const f of readdirSync(DIR)) {
      const size = statSync(`${DIR}/${f}`).size
      total += size
      if (f.endsWith('.gif')) {
        expect(size, f).toBeLessThanOrEqual(600 * 1024)
        expect(dims(f)[0], f).toBeLessThanOrEqual(720)
      }
    }
    expect(total).toBeLessThanOrEqual(7 * 1024 * 1024)
    expect(PWA_OPTIONS.workbox.globPatterns?.join()).toMatch(/\bgif\b/)
  })

  it('P3-023: every PNG is cropped to its subject: shown in the 720 px column its 13 px text stays ≥ 10 px', () => {
    for (const m of media.filter((x) => x.kind === 'png')) expect(dims(`${m.id}.png`)[0], m.id).toBeLessThanOrEqual(Math.floor(720 * 1.3))
  })

  it('P3-023: each GIF poster is its walkthrough\'s title frame: no two posters are the same picture', () => {
    const hashes = media.filter((x) => x.kind === 'gif').map((m) => createHash('md5').update(readFileSync(`${DIR}/${m.id}.poster.png`)).digest('hex'))
    expect(new Set(hashes).size).toBe(hashes.length)
  })

  it('every figure names a bundled file and has alt text; every file is shown', () => {
    for (const f of figures) {
      expect(HELP_MEDIA, `${f.topic}: ${f.file}`).toHaveProperty([f.file])
      expect(f.alt.trim().length, `${f.topic}: alt for ${f.file}`).toBeGreaterThan(10)
    }
    for (const file of Object.keys(HELP_MEDIA)) expect(figures.map((f) => f.file), file).toContain(file)
  })

  it('every topic about a UI task has a picture', () => {
    for (const t of HELP_TOPICS) if (!NO_PICTURE.includes(t.id)) expect(figures.map((f) => f.topic), t.id).toContain(t.id)
  })

  it('each walkthrough GIF follows numbered steps equal to its captions, and is captioned with its title', () => {
    for (const m of media.filter((x) => x.kind === 'gif')) {
      const spec = walkthrough(m.walkthrough!)
      const says = spec.steps.flatMap((s) => s.say ?? [])
      const fig = figures.find((f) => f.file === `${m.id}.gif`)!
      expect(fig.caption, m.id).toBe(spec.title)
      const lines = [...fig.before]
      while (lines.length && !lines.at(-1)!.trim()) lines.pop()
      const steps: string[] = []
      while (lines.length && /^\d+\.\s/.test(lines.at(-1)!)) steps.unshift(lines.pop()!)
      expect(steps, m.id).toEqual(says.map((s, i) => `${i + 1}. ${s}`))
    }
  })

  it('each walkthrough GIF records at 1440 wide (top bar labels show) through a crop window that keeps UI text at ≥ 11px', () => {
    for (const m of media.filter((x) => x.kind === 'gif')) {
      const spec = walkthrough(m.walkthrough!)
      expect(spec.viewport, m.id).toMatch(/^1440x/)
      // the GIF is at most 720 wide: 13px UI text in a window W wide shows at 13 * 720 / W px
      expect(spec.crop?.width, m.id).toBeLessThanOrEqual(Math.floor((13 * 720) / 11))
      // `code` in a caption is drawn in the mono font: the backticks must pair up
      for (const s of spec.steps.flatMap((x) => x.say ?? [])) expect(s.split('`').length % 2, `${m.id}: ${s}`).toBe(1)
    }
  })
})
