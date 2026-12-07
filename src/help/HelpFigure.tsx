import { useId, useRef, useState } from 'react'
import { Maximize2, Pause, Play } from 'lucide-react'
import { Dialog } from '../ui/kit/Dialog'
import type { HelpMediaInfo } from './types'

const I = { size: 16, strokeWidth: 1.5, 'aria-hidden': true } as const
/** Only bundled help media: `help/<name>.png|gif`, same origin, one directory. */
const PATH = /^help\/([a-z0-9-]+\.(?:png|gif))$/
const still = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
const url = (file: string) => `${import.meta.env.BASE_URL}help/${file}`

/** The media file a figure's src names, or null when it is not a known bundled help image. */
export function mediaFile(src: string, media: Record<string, HelpMediaInfo>): string | null {
  const m = PATH.exec(src)
  return m && Object.hasOwn(media, m[1]) ? m[1] : null
}

interface Media {
  file: string
  info: HelpMediaInfo
  alt: string
}

/**
 * The picture plus, for a GIF, its Pause animation / Play animation button (WCAG 2.2.2). Pause holds the frame
 * showing (copied to a canvas); where that can't be drawn it shows the still poster. Under prefers-reduced-motion
 * it starts as the poster. `lazy`: in the page flow (the lightbox loads at once).
 */
function useAnim({ file, info, alt }: Media, about: string | undefined, lazy: boolean) {
  const anim = file.endsWith('.gif') && !!info.poster
  const [play, setPlay] = useState(() => !still())
  const [held, setHeld] = useState(false) // the canvas holds the paused frame
  const img = useRef<HTMLImageElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const toggle = () => {
    if (play) {
      const ctx = img.current?.complete ? canvas.current?.getContext('2d') : null
      ctx?.drawImage(img.current!, 0, 0, info.width, info.height)
      setHeld(!!ctx)
    } else setHeld(false)
    setPlay(!play)
  }
  const src = url(anim && !play && !held ? info.poster! : file)
  const picture = (
    <>
      <img ref={img} src={src} alt={alt} width={info.width} height={info.height} hidden={held} loading={lazy ? 'lazy' : undefined} decoding="async" />
      {anim && <canvas ref={canvas} role="img" aria-label={alt} width={info.width} height={info.height} hidden={!held} />}
    </>
  )
  const button = anim && (
    <button type="button" data-tip="none" className="btn" aria-describedby={about} onClick={toggle}>
      {play ? <Pause {...I} /> : <Play {...I} />}
      {play ? 'Pause animation' : 'Play animation'}
    </button>
  )
  return { picture, button }
}

/** Open full size: the picture at its own pixel size (scrolls when the window is narrower), with its own Pause. */
function Lightbox({ media, title, onClose }: { media: Media; title: string; onClose(): void }) {
  const { picture, button } = useAnim(media, undefined, false)
  return (
    <Dialog open title={title} onClose={onClose} wide className="help-lightbox" footer={button || undefined}>
      <div className="help-lightbox-pic">{picture}</div>
    </Dialog>
  )
}

/**
 * A help screenshot or walkthrough, captioned right under the picture, then its controls: Pause animation for a
 * GIF and Open full size (the docked panel shrinks the picture to about half).
 */
export function HelpFigure({ file, info, alt, caption }: { file: string; info: HelpMediaInfo; alt: string; caption?: string }) {
  const [big, setBig] = useState(false)
  const capId = useId()
  const about = caption ? capId : undefined
  const { picture, button } = useAnim({ file, info, alt }, about, true)
  return (
    <figure className="help-fig">
      {picture}
      {caption && <figcaption id={capId}>{caption}</figcaption>}
      <span className="help-fig-acts">
        {button}
        <button type="button" data-tip="none" className="btn" aria-describedby={about} onClick={() => setBig(true)}>
          <Maximize2 {...I} />
          Open full size
        </button>
      </span>
      {big && <Lightbox media={{ file, info, alt }} title={caption ?? alt} onClose={() => setBig(false)} />}
    </figure>
  )
}
