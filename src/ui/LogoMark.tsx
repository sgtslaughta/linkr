/** Linkr mark: accent square, on-accent "L". Same path as public/favicon.svg; follows the active theme and mode. */
export function LogoMark({ size = 20 }: { size?: number }) {
  return (
    <svg className="logo" width={size} height={size} viewBox="0 0 64 64" aria-hidden focusable="false">
      <rect width="64" height="64" rx="14" fill="var(--accent)" />
      <path d="M19 14h10v26h16v10H19z" fill="var(--on-accent)" />
    </svg>
  )
}
