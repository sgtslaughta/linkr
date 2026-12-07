import { LENSES, type Lens } from '../../views/lens'
import { Tooltip } from '../tooltip/Tooltip'

/** How the list arranges links: groups (tree), by domain, tag or type, or flat. Session-only. */
export function LensSelect({ value, onChange }: { value: Lens; onChange(l: Lens): void }) {
  return (
    <>
    <label className="lens">
      <span className="lens-l">Group by</span>
      <Tooltip label="Arrange links by group, site, tag or type (this session)">
        <select
          value={value}
          onChange={(e) => onChange(e.target.value as Lens)}
          aria-describedby="lens-why"
        >
          {LENSES.map((l) => (
            <option key={l.id} value={l.id}>{l.label}</option>
          ))}
        </select>
      </Tooltip>
    </label>
    <span id="lens-why" className="sr-only">Arrange links by group, site, tag or type (this session)</span>
    </>
  )
}
