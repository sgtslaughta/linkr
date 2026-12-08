import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { Stepper } from './Stepper'
import { ChoiceTiles, Segmented } from './Choice'
import { Switch } from './Switch'
import { SecretField } from './SecretField'

const STEPS = [
  { id: 'where', label: 'Where' },
  { id: 'connect', label: 'Connect' },
  { id: 'check', label: 'Check' },
  { id: 'done', label: 'Done' },
]

describe('Stepper', () => {
  it('marks current with aria-current, completed with a check, and only goes back', async () => {
    const user = userEvent.setup()
    const onGo = vi.fn()
    render(<Stepper steps={STEPS} current={2} onGo={onGo} />)
    const nav = screen.getByRole('navigation', { name: 'Setup steps' })
    const items = nav.querySelectorAll('li')
    expect(items).toHaveLength(4)
    expect(items[2]).toHaveAttribute('aria-current', 'step')
    expect(items[0]).toHaveTextContent(/Where.*complete/)
    expect(items[3]).toHaveTextContent(/Done.*upcoming/)
    await user.click(screen.getByRole('button', { name: /Connect/ }))
    expect(onGo).toHaveBeenCalledWith(1)
    // upcoming and current steps are not buttons
    expect(screen.queryByRole('button', { name: /Done/ })).toBeNull()
    expect(screen.queryByRole('button', { name: /Check/ })).toBeNull()
    expect(screen.getByText('Step 3 of 4 · Check')).not.toHaveAttribute('aria-hidden') // the narrow form must reach screen readers
  })
})

function Tiles({ onChange = () => {} }: { onChange?(v: string): void }) {
  const [v, setV] = useState('a')
  return (
    <ChoiceTiles
      label="Kind"
      value={v}
      onChange={(x) => (setV(x), onChange(x))}
      options={[
        { value: 'a', title: 'Alpha', desc: 'First', badges: ['Syncs across devices'] },
        { value: 'b', title: 'Beta', desc: 'Second' },
        { value: 'c', title: 'Gamma', desc: 'Third' },
      ]}
    />
  )
}

describe('ChoiceTiles', () => {
  it('is a radiogroup: arrows move and select, one tab stop', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Tiles onChange={onChange} />)
    const group = screen.getByRole('radiogroup', { name: 'Kind' })
    const radios = screen.getAllByRole('radio')
    expect(group).toContainElement(radios[0])
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1])
    expect(radios[0]).toHaveAttribute('aria-checked', 'true')
    expect(radios[0]).toHaveTextContent('Syncs across devices')
    await user.tab()
    expect(radios[0]).toHaveFocus()
    await user.keyboard('{ArrowRight}')
    expect(radios[1]).toHaveFocus()
    expect(radios[1]).toHaveAttribute('aria-checked', 'true')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(radios[0]).toHaveFocus() // wraps
    await user.keyboard('{End}')
    expect(radios[2]).toHaveAttribute('aria-checked', 'true')
    await user.keyboard('{ArrowLeft}{Home}')
    expect(onChange).toHaveBeenLastCalledWith('a')
  })
})

describe('Segmented', () => {
  it('selects by click and arrows', async () => {
    const user = userEvent.setup()
    function H() {
      const [v, setV] = useState<0 | 30>(30)
      return <Segmented<0 | 30> label="Watch" value={v} onChange={setV} options={[{ value: 0, label: 'Off' }, { value: 30, label: '30 s' }]} />
    }
    render(<H />)
    await user.click(screen.getByRole('radio', { name: 'Off' }))
    expect(screen.getByRole('radio', { name: 'Off' })).toHaveAttribute('aria-checked', 'true')
    await user.keyboard('{ArrowRight}')
    expect(screen.getByRole('radio', { name: '30 s' })).toHaveAttribute('aria-checked', 'true')
  })
})

describe('Switch', () => {
  it('is a labelled switch with a description', async () => {
    const user = userEvent.setup()
    function H() {
      const [on, setOn] = useState(false)
      return <Switch label="Encrypt" desc="With a passphrase" checked={on} onChange={setOn} />
    }
    render(<H />)
    const sw = screen.getByRole('switch', { name: 'Encrypt' })
    expect(sw).toHaveAccessibleDescription('With a passphrase')
    expect(sw).toHaveAttribute('aria-checked', 'false')
    await user.click(sw)
    expect(sw).toHaveAttribute('aria-checked', 'true')
    await user.keyboard(' ')
    expect(sw).toHaveAttribute('aria-checked', 'false')
  })
})

describe('SecretField', () => {
  it('hides by default, toggles, never mirrors the secret into an attribute', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const { container } = render(<SecretField label="Token" initial="" hint="Needs the gist scope." onChange={onChange} />)
    const input = screen.getByLabelText('Token')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAccessibleDescription(/Needs the gist scope\. Stored only on this device\./)
    await user.type(input, 'ghp_SECRET')
    expect(onChange).toHaveBeenLastCalledWith('ghp_SECRET')
    await user.click(screen.getByRole('button', { name: 'Show Token' }))
    expect(input).toHaveAttribute('type', 'text')
    expect(screen.getByRole('button', { name: 'Show Token' })).toHaveAttribute('aria-pressed', 'true')
    expect(container.innerHTML).not.toContain('ghp_SECRET')
  })
  it('links an error and restores a kept value without an attribute', () => {
    const { container } = render(<SecretField label="Token" initial="kept_SECRET" error="Paste a token." onChange={() => {}} />)
    const input = screen.getByLabelText('Token') as HTMLInputElement
    expect(input.value).toBe('kept_SECRET')
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input).toHaveAccessibleDescription(/Paste a token\./)
    expect(container.innerHTML).not.toContain('kept_SECRET')
  })
})
