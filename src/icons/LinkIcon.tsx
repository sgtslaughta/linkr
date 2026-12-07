import { createElement, useEffect, useState } from 'react'
import { icons, type LucideIcon } from 'lucide-react'
import type { Link, Settings } from '../model/types'
import { useResolvedTheme } from '../theme/useTheme'
import { Glyph } from './Glyph'
import { brandInk, letterInk } from './ink'
import { noteImg, resolveIcon, type IconSpec } from './resolve'
import { loadLogoIndex, useIconSets, whenIdle } from './sets'

/** 'book-open' -> BookOpen component, undefined when lucide has no such icon. */
export function lucideIcon(name: string): LucideIcon | undefined {
  const key = name.replace(/(^|[-_ ])(\w)/g, (_, __, c: string) => c.toUpperCase())
  return Object.hasOwn(icons, key) ? (icons as Record<string, LucideIcon>)[key] : undefined
}

function Spec({ spec, size, ground, onImgError }: { spec: IconSpec; size: number; ground: string; onImgError: (s: IconSpec, ok: boolean) => void }) {
  switch (spec.kind) {
    case 'emoji':
      return <span style={{ fontSize: size * 0.8, lineHeight: 1 }}>{spec.value}</span>
    case 'lucide': {
      const Cmp = lucideIcon(spec.name)
      if (Cmp) return createElement(Cmp, { size, 'aria-hidden': true })
      return <Letter letter={spec.name[0]?.toUpperCase() ?? '?'} color="#00A3E0" size={size} ground={ground} />
    }
    case 'glyph':
      // the normal chain (brand, favicon, letter) shows while the set's chunk loads, if it fails, or for an unknown name
      return <Glyph value={spec.value} size={size} ground={ground} fallback={<Spec spec={spec.fallback} size={size} ground={ground} onImgError={onImgError} />} />
    case 'brand':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={spec.title}>
          <path d={spec.path} fill={brandInk(spec.hex, ground)} />
        </svg>
      )
    case 'img':
      return <img src={spec.src} width={size} height={size} alt="" draggable={false} onError={() => onImgError(spec, false)} onLoad={() => onImgError(spec, true)} />
    case 'letter':
      return <Letter letter={spec.letter} color={spec.color} size={size} ground={ground} />
  }
}

function Letter({ letter, color, size, ground }: { letter: string; color: string; size: number; ground: string }) {
  const ink = letterInk(color, ground)
  return (
    <span
      aria-hidden
      style={{
        width: size, height: size, background: ink.bg, color: ink.fg, fontWeight: 700,
        fontSize: size * 0.6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      {letter}
    </span>
  )
}

/** Skip images (by src) that failed to load, keeping any glyph wrapper around them. */
function peel(spec: IconSpec, dead: string[]): IconSpec {
  if (spec.kind === 'glyph') return { ...spec, fallback: peel(spec.fallback, dead) }
  return spec.kind === 'img' && dead.includes(spec.src) ? peel(spec.fallback, dead) : spec
}

interface Props { link: Link; size?: number; iconService?: Settings['iconService']; ground?: string }

/** A link's icon on `ground` (default: the theme ground): marks that would vanish there take the text colour. */
export function LinkIcon({ link, size = 20, iconService = 'direct', ground }: Props) {
  const [dead, setDead] = useState<string[]>([])
  useIconSets()
  const bg = useResolvedTheme().tokens.bg
  const auto = !link.icon?.trim()
  // after first paint: the small host -> logo index; the logos themselves load only when one is drawn
  useEffect(() => void (auto && whenIdle(() => void loadLogoIndex())), [auto])
  const spec = peel(resolveIcon(link, iconService, navigator.onLine), dead)
  return <Spec spec={spec} size={size} ground={ground ?? bg} onImgError={(s, ok) => {
    noteImg(s, ok)
    if (!ok && s.kind === 'img') setDead((d) => [...d, s.src])
  }} />
}
