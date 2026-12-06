import { createElement, useState } from 'react'
import { icons, type LucideIcon } from 'lucide-react'
import type { Link, Settings } from '../model/types'
import { resolveIcon, type IconSpec } from './resolve'

/** 'book-open' -> BookOpen component, undefined when lucide has no such icon. */
export function lucideIcon(name: string): LucideIcon | undefined {
  const key = name.replace(/(^|[-_ ])(\w)/g, (_, __, c: string) => c.toUpperCase())
  return Object.hasOwn(icons, key) ? (icons as Record<string, LucideIcon>)[key] : undefined
}

function Spec({ spec, size, onImgError }: { spec: IconSpec; size: number; onImgError: () => void }) {
  switch (spec.kind) {
    case 'emoji':
      return <span style={{ fontSize: size * 0.8, lineHeight: 1 }}>{spec.value}</span>
    case 'lucide': {
      const Cmp = lucideIcon(spec.name)
      if (Cmp) return createElement(Cmp, { size, 'aria-hidden': true })
      return <Letter letter={spec.name[0]?.toUpperCase() ?? '?'} color="#00A3E0" size={size} />
    }
    case 'brand':
      return (
        <svg width={size} height={size} viewBox="0 0 24 24" role="img" aria-label={spec.title}>
          <path d={spec.path} fill={`#${spec.hex}`} />
        </svg>
      )
    case 'img':
      return <img src={spec.src} width={size} height={size} alt="" draggable={false} onError={onImgError} />
    case 'letter':
      return <Letter letter={spec.letter} color={spec.color} size={size} />
  }
}

function Letter({ letter, color, size }: { letter: string; color: string; size: number }) {
  return (
    <span
      aria-hidden
      style={{
        width: size, height: size, background: color, color: '#111', fontWeight: 700,
        fontSize: size * 0.6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
      }}
    >
      {letter}
    </span>
  )
}

interface Props { link: Link; size?: number; iconService?: Settings['iconService'] }

export function LinkIcon({ link, size = 20, iconService = 'duckduckgo' }: Props) {
  const [failed, setFailed] = useState(0)
  let spec = resolveIcon(link, iconService, navigator.onLine)
  for (let i = 0; i < failed && spec.kind === 'img'; i++) spec = spec.fallback
  return <Spec spec={spec} size={size} onImgError={() => setFailed((n) => n + 1)} />
}
