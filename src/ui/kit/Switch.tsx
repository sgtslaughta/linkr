import { useId } from 'react'
import { Tooltip } from '../tooltip/Tooltip'

interface Props {
  label: string
  desc?: string
  checked: boolean
  onChange(on: boolean): void
  disabled?: boolean
}

/** On/off switch (role=switch): a track with a knob plus the words On/Off, so state never rests on colour. */
export function Switch({ label, desc, checked, onChange, disabled }: Props) {
  const id = useId()
  return (
    <div className="sw">
      <Tooltip label={desc ?? label}>
        <button
          type="button"
          role="switch"
          className="sw-b"
          aria-checked={checked}
          aria-labelledby={`${id}-l`}
          aria-describedby={desc ? `${id}-d` : undefined}
          disabled={disabled}
          onClick={() => onChange(!checked)}
        >
          <span className="sw-track" aria-hidden>
            <span className="sw-knob" />
          </span>
          <span className="sw-state" aria-hidden>
            {checked ? 'On' : 'Off'}
          </span>
        </button>
      </Tooltip>
      <span className="sw-txt">
        <span id={`${id}-l`} className="sw-l">
          {label}
        </span>
        {desc && (
          <small id={`${id}-d`} className="sw-d">
            {desc}
          </small>
        )}
      </span>
    </div>
  )
}
