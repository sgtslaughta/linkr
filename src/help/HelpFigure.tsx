import { useId, useState } from 'react'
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

/** The picture: a GIF plays, or shows its still poster while paused (browsers can't hold a GIF's current frame). */
function Picture({ file, info, alt, play, lazy }: Media & { play: boolean; lazy?: boolean }) {
  const anim = file.endsWith('.gif') && !!info.poster
  const src = url(anim && !play ? info.poster! : file)
  return <img src={src} alt={alt} width={info.width} height={info.height} loading={lazy ? 'lazy' : undefined} decoding="async" />
}

/** Pause animation / Play animation (WCAG 2.2.2). */
function PlayButton({ play, onToggle, about }: { play: boolean; onToggle(): void; about?: string }) {
  return (
    <button type="button" data-tip="none" className="btn" aria-describedby={about} onClick={onToggle}>
      {play ? <Pause {...I} /> : <Play {...I} />}
      {play ? 'Pause animation' : 'Play animation'}
    </button>
  )
}

/**
 * A help screenshot or walkthrough, captioned right under the picture, then its controls: Pause animation for a
 * GIF (under prefers-reduced-motion it starts paused, on the poster) and Open full size, which shows the picture
 * at its own pixel size in a dialog (scrolled when the window is narrower) with the same Pause state.
 */
export function HelpFigure({ file, info, alt, caption }: { file: string; info: HelpMediaInfo; alt: string; caption?: string }) {
  const anim = file.endsWith('.gif') && !!info.poster
  const [play, setPlay] = useState(() => !still())
  const [big, setBig] = useState(false)
  const capId = useId()
  const about = caption ? capId : undefined
  const media = { file, info, alt }
  const toggle = () => setPlay(!play)
  return (
    <figure className="help-fig">
      <Picture {...media} play={play} lazy />
      {caption && <figcaption id={capId}>{caption}</figcaption>}
      <span className="help-fig-acts">
        {anim && <PlayButton play={play} onToggle={toggle} about={about} />}
        <button type="button" data-tip="none" className="btn" aria-describedby={about} onClick={() => setBig(true)}>
          <Maximize2 {...I} />
          Open full size
        </button>
      </span>
      <Dialog open={big} title={caption ?? alt} onClose={() => setBig(false)} wide className="help-lightbox" footer={anim ? <PlayButton play={play} onToggle={toggle} /> : undefined}>
        <div className="help-lightbox-pic" tabIndex={0} role="group" aria-label="Full-size picture, scrolls sideways">
          <Picture {...media} play={play} />
        </div>
      </Dialog>
    </figure>
  )
}
