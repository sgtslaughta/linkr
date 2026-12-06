import { createElement, useEffect, useState } from 'react'
import { icons, type LucideIcon } from 'lucide-react'
import type { Link, Settings } from '../model/types'
import { useResolvedTheme } from '../theme/useTheme'
import { Glyph } from './Glyph'
import { brandInk, letterInk } from './ink'
import { resolveIcon, type IconSpec } from './resolve'
import { loadSet, useIconSets } from './sets'

/** 'book-open' -> BookOpen component, undefined when lucide has no such icon. */
export function lucideIcon(name: string): LucideIcon | undefined {
  const key = name.replace(/(^|[-_ ])(\w)/g, (_, __, c: string) => c.toUpperCase())
  return Object.hasOwn(icons, key) ? (icons as Record<string, LucideIcon>)[key] : undefined
}

function Spec({ spec, size, ground, onImgError }: { spec: IconSpec; size: number; ground: string; onImgError: () => void }) {
  switch (spec.kind) {
    case 'emoji':
      return <span style={{ fontSize: size * 0.8, lineHeight: 1 }}>{spec.value}</span>
    case 'lucide': {
      const Cmp = lucideIcon(spec.name)
      if (Cmp) return createElement(Cmp, { size, 'aria-hidden': true })
      return <Letter letter={spec.name[0]?.toUpperCase() ?? '?'} color="#00A3E0" size={size} ground={ground} />
    }
    case 'glyph':
      return <Glyph value={spec.value} size={size} ground={ground} />
    case 'brand':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={spec.title}>
          <path d={spec.path} fill={brandInk(spec.hex, ground)} />
        </svg>
      )
    case 'img':
      return <img src={spec.src} width={size} height={size} alt="" draggable={false} onError={onImgError} />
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

interface Props { link: Link; size?: number; iconService?: Settings['iconService']; ground?: string }

/** A link's icon on `ground` (default: the theme ground): marks that would vanish there take the text colour. */
export function LinkIcon({ link, size = 20, iconService = 'direct', ground }: Props) {
  const [failed, setFailed] = useState(0)
  useIconSets()
  const bg = useResolvedTheme().tokens.bg
  const auto = !link.icon?.trim()
  useEffect(() => void (auto && loadSet('logos')), [auto])
  let spec = resolveIcon(link, iconService, navigator.onLine)
  for (let i = 0; i < failed && spec.kind === 'img'; i++) spec = spec.fallback
  return <Spec spec={spec} size={size} ground={ground ?? bg} onImgError={() => setFailed((n) => n + 1)} />
}
