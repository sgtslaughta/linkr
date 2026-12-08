import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test } from 'vitest'
import type { Link } from '../model/types'
import { GlyphPicker } from '../ui/GlyphPicker'
import { LinkIcon } from './LinkIcon'
import { IMPORTS, loadSet, setStatus } from './sets'

// The emoji chunk is blocked (an airgapped proxy, a broken cache): icons fall back, the picker offers a retry.
const real = IMPORTS.fun
const blocked = () => Promise.reject(new Error('blocked'))
afterEach(() => void (IMPORTS.fun = real))

const mk = (icon: string): Link => ({ id: 'l_00000000', url: 'ftp://zzqq-unknown.test/', title: 'Zed', icon, added: '', updated: '' })

test('a stored fun: icon shows the letter avatar while its chunk loads and when it fails', async () => {
  IMPORTS.fun = blocked
  const { container } = render(<LinkIcon link={mk('fun:fire')} />)
  expect(container.textContent).toBe('Z') // loading
  await act(() => loadSet('fun'))
  expect(setStatus('fun')).toBe('failed')
  expect(container.textContent).toBe('Z') // failed
  expect(container.querySelector('svg')).toBeNull()
})

test('the picker says a set could not load and retries it', async () => {
  expect(setStatus('fun')).toBe('failed') // from the test above
  const user = userEvent.setup()
  render(<GlyphPicker value="" onPick={() => {}} onClose={() => {}} />)
  const alert = await screen.findByRole('alert')
  expect(alert).toHaveTextContent('Couldn’t load Fun (Fluent Emoji).')
  IMPORTS.fun = real
  await user.click(within(alert).getByRole('button', { name: 'Try again' }))
  await waitFor(() => expect(setStatus('fun')).toBe('done'))
  await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument())
  expect(screen.getByRole('button', { name: /^Fun \(Fluent Emoji\), / })).toBeInTheDocument()
})

test('an unknown name in a loaded set falls back too', async () => {
  const { container } = render(<LinkIcon link={mk('fun:no-such-emoji')} />)
  await act(() => loadSet('fun'))
  expect(setStatus('fun')).toBe('done')
  expect(container.textContent).toBe('Z')
})
