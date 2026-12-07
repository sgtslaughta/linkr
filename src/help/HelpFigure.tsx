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

/**
 * A help screenshot or walkthrough. A GIF plays with a Pause animation button (WCAG 2.2.2); under
 * prefers-reduced-motion it starts as its still poster with Play animation instead. Open full size
 * shows it at its own size in a dialog (the docked panel shrinks it to about half).
 */
export function HelpFigure({ file, info, alt, caption }: { file: string; info: HelpMediaInfo; alt: string; caption?: string }) {
  const anim = file.endsWith('.gif') && !!info.poster
  const [play, setPlay] = useState(() => !still())
  const [big, setBig] = useState(false)
  const capId = useId()
  const src = url(anim && !play ? info.poster! : file)
  const about = caption ? capId : undefined
  return (
    <figure className="help-fig">
      <img src={src} alt={alt} width={info.width} height={info.height} loading="lazy" decoding="async" />
      <span className="help-fig-acts">
        {anim && (
          <button type="button" data-tip="none" className="btn" aria-describedby={about} onClick={() => setPlay(!play)}>
            {play ? <Pause {...I} /> : <Play {...I} />}
            {play ? 'Pause animation' : 'Play animation'}
          </button>
        )}
        <button type="button" data-tip="none" className="btn" aria-describedby={about} onClick={() => setBig(true)}>
          <Maximize2 {...I} />
          Open full size
        </button>
      </span>
      {caption && <figcaption id={capId}>{caption}</figcaption>}
      <Dialog open={big} title={caption ?? alt} onClose={() => setBig(false)} wide className="help-lightbox">
        <img src={src} alt={alt} width={info.width} height={info.height} />
      </Dialog>
    </figure>
  )
}
