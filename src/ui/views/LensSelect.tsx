import { LENSES, type Lens } from '../../views/lens'

/** How the list arranges links: groups (tree), by domain, tag or type, or flat. Session-only. */
export function LensSelect({ value, onChange }: { value: Lens; onChange(l: Lens): void }) {
  return (
    <>
    <label className="lens">
      <span className="lens-l">Group by</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as Lens)}
        aria-describedby="lens-why"
        title="Arrange the links by group, site, tag or type, or as one flat list (this session only)"
      >
        {LENSES.map((l) => (
          <option key={l.id} value={l.id}>{l.label}</option>
        ))}
      </select>
    </label>
    <span id="lens-why" className="sr-only">Arrange the links by group, site, tag or type, or as one flat list (this session only)</span>
    </>
  )
}
