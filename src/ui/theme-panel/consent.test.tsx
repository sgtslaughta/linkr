import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { del, get } from 'idb-keyval'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useSources } from '../../storage/connect'
import { useLibrary } from '../../store/library'
import { cssHash, sanitizeCss, scopeCss } from '../../theme/customCss'
import { getDeviceTheme, setDeviceTheme } from '../../theme/device'
import type { ThemeSettings } from '../../theme/types'
import { openPanel, section } from './testkit'
import { tipText } from '../tooltip/testkit'

const theme = () => useLibrary.getState().collection.settings.theme
const hashOf = async (raw: string) => cssHash(scopeCss(sanitizeCss(raw).css))
const WAIT = 'This library has custom CSS, off on this device until you allow it. Review it below.'
const REMOTE = { id: 's_url', name: 'Team', kind: 'url' as const, url: 'https://x.test/l.yaml' }

function load(t: ThemeSettings, remote = false) {
  act(() => {
    useSources.setState({ ready: true, sources: remote ? [REMOTE] : [], activeId: remote ? REMOTE.id : null, sample: false })
    const c = structuredClone(SAMPLE)
    c.settings.theme = t
    useLibrary.getState().load(c)
  })
}

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  await del('device:css-allowed')
})

test('remote CSS waiting for consent: editor starts empty; Apply of typed CSS never allows the remote hash', async () => {
  load({ customCss: 'b{color:red}' }, true)
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  const box = within(css).getByRole('textbox', { name: 'Custom CSS' })
  expect(box).toHaveValue('')
  expect(css).toHaveTextContent(WAIT)
  expect(tipText(within(css).getByRole('button', { name: 'Allow on this device' }))).toBeTruthy()
  // P2-039: the CSS waiting for consent is shown read-only before it is allowed, never put in the editor
  expect(within(css).getByRole('region', { name: 'CSS waiting for your OK' })).toHaveTextContent('b{color:red}')
  await user.click(box)
  await user.paste('a{color:blue}')
  await user.click(within(css).getByRole('button', { name: 'Apply custom CSS' }))
  await waitFor(() => expect(theme().customCss).toBe('a{color:blue}'))
  expect(await get('device:css-allowed')).toEqual([await hashOf('a{color:blue}')])
})

test('remote CSS that sanitizing empties is still gated: empty editor, Allow disabled, problems shown', async () => {
  load({ customCss: 'b{color:red}}' }, true)
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  expect(within(css).getByRole('textbox', { name: 'Custom CSS' })).toHaveValue('')
  expect(css).toHaveTextContent(WAIT)
  await waitFor(() => expect(within(css).getByRole('button', { name: 'Allow on this device' })).toBeOff())
  expect(within(css).getByText('Unbalanced braces')).toBeInTheDocument()
})

test('remote CSS over the length limit is gated: empty editor', async () => {
  load({ customCss: 'a{}' + ' '.repeat(19998) }, true)
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  expect(within(css).getByRole('textbox', { name: 'Custom CSS' })).toHaveValue('')
  expect(css).toHaveTextContent(WAIT)
})

test('Apply on a remote source: no "changed" notice while the new hash is computed', async () => {
  load({}, true)
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  const box = within(css).getByRole('textbox', { name: 'Custom CSS' })
  await user.click(box)
  await user.paste('a{color:blue}')
  await user.click(within(css).getByRole('button', { name: 'Apply custom CSS' }))
  await waitFor(() => expect(theme().customCss).toBe('a{color:blue}'))
  expect(css).not.toHaveTextContent("The library's CSS changed")
  expect(box).toHaveValue('a{color:blue}')
  await act(async () => {})
  expect(css).not.toHaveTextContent("The library's CSS changed")
  expect(css).not.toHaveTextContent('off on this device until you allow it')
})

test('Allow on this device allows the collection CSS, then the editor prefills', async () => {
  load({ customCss: 'b{color:red}' }, true)
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  await user.click(await within(css).findByRole('button', { name: 'Allow on this device' }))
  await waitFor(() => expect(within(css).getByRole('textbox', { name: 'Custom CSS' })).toHaveValue('b{color:red}'))
  expect(await get('device:css-allowed')).toEqual([await hashOf('b{color:red}')])
  expect(within(css).queryByRole('button', { name: 'Allow on this device' })).toBeNull()
})

test('library CSS changing while open: unedited draft refreshes, edited draft offers Reload', async () => {
  load({ customCss: 'a{color:red}' })
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  const box = within(css).getByRole('textbox', { name: 'Custom CSS' })
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme.customCss = 'a{color:green}')))
  expect(box).toHaveValue('a{color:green}')
  await user.type(box, ' ')
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme.customCss = 'a{color:blue}')))
  expect(css).toHaveTextContent("The library's CSS changed")
  await user.click(within(css).getByRole('button', { name: 'Reload' }))
  expect(box).toHaveValue('a{color:blue}')
})

test('local background active, All devices scope: Blur goes to the device, never the library', async () => {
  load({})
  await setDeviceTheme({ background: { kind: 'local', value: 'bg_abcdefgh' } })
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: 'All devices' }))
  const bg = await section(user, panel, 'Background')
  fireEvent.change(await within(bg).findByRole('slider', { name: 'Blur' }), { target: { value: '7' } })
  await waitFor(async () => expect((await getDeviceTheme())?.background).toEqual({ kind: 'local', value: 'bg_abcdefgh', blur: 7 }))
  expect(theme().background).toBeUndefined()
})

test('Both modes writes tokens.X and drops light.X / dark.X in one undo step', async () => {
  load({ light: { fg: '#222222' }, dark: { fg: '#eeeeee' } })
  const { user, panel } = await openPanel()
  const colors = await section(user, panel, 'Colors')
  await user.click(within(colors).getByRole('checkbox', { name: /Both modes/ }))
  const fg = within(colors).getByRole('textbox', { name: 'Text' })
  await user.clear(fg)
  await user.type(fg, '#333333{Enter}')
  expect(theme().tokens?.fg).toBe('#333333')
  expect(theme().light?.fg).toBeUndefined()
  expect(theme().dark?.fg).toBeUndefined()
  act(() => useLibrary.getState().undo())
  expect(theme()).toMatchObject({ light: { fg: '#222222' }, dark: { fg: '#eeeeee' } })
  expect(theme().tokens?.fg).toBeUndefined()
})

test('font weight writes --weight on html', async () => {
  load({})
  const { user, panel } = await openPanel()
  const type = await section(user, panel, 'Type')
  fireEvent.change(within(type).getByRole('slider', { name: 'Font weight' }), { target: { value: '600' } })
  expect(theme().tokens?.weight).toBe('600')
  await waitFor(() => expect(document.documentElement.style.getPropertyValue('--weight')).toBe('600'))
})

test('Save current as…: synced scope snapshots the library only; device scope what is on screen', async () => {
  load({ tokens: { space: '6px' } })
  await setDeviceTheme({ base: 'terminal-yellow', tokens: { radius: '9px' } })
  const { user, panel } = await openPanel()
  expect(await within(panel).findByText(/This device overrides this/)).toBeInTheDocument()
  await user.click(within(panel).getByRole('radio', { name: 'All devices' }))
  const pre = await section(user, panel, 'Presets')
  const name = within(pre).getByRole('textbox', { name: 'Preset name' })
  await user.type(name, 'Lib')
  await user.click(within(pre).getByRole('button', { name: 'Save current as preset' }))
  await user.click(within(panel).getByRole('radio', { name: 'This device only' }))
  await user.type(name, 'Screen')
  await user.click(within(pre).getByRole('button', { name: 'Save current as preset' }))
  const [lib, screenP] = theme().presets!
  expect(lib.theme).toEqual({ base: 'catalog-number', tokens: { space: '6px' } })
  expect(screenP.theme).toEqual({ base: 'terminal-yellow', tokens: { space: '6px', radius: '9px' } })
  expect(theme().base).toBeUndefined()
  expect(screen.getByRole('dialog', { name: 'Appearance' })).toBeInTheDocument()
})

test('P2-038/P2-100: placeholder uses a stable class; Apply says why it is off', async () => {
  load({})
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  expect(within(css).getByRole('textbox', { name: 'Custom CSS' })).toHaveAttribute('placeholder', expect.stringMatching(/^\.tile \{/))
  expect(tipText(within(css).getByRole('button', { name: 'Apply custom CSS' }))).toBe('No changes to apply yet')
})
