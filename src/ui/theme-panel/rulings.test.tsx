import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { del, get } from 'idb-keyval'
import { beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useSources } from '../../storage/connect'
import { useLibrary } from '../../store/library'
import { cssHash, sanitizeCss, scopeCss } from '../../theme/customCss'
import { getDeviceTheme } from '../../theme/device'
import { openPanel, section } from './testkit'
import { hoverTip } from '../tooltip/testkit'

const theme = () => useLibrary.getState().collection.settings.theme

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  await del('device:css-allowed')
  act(() => {
    useSources.setState({ ready: true, sources: [], activeId: null, sample: false })
    useLibrary.getState().load(structuredClone(SAMPLE))
  })
})

test('every control and Reset button has a name and a tooltip', async () => {
  const { panel } = await openPanel()
  for (const d of panel.querySelectorAll('details')) d.open = true
  const controls = panel.querySelectorAll<HTMLInputElement>('input, select, textarea, button')
  expect(controls.length).toBeGreaterThan(40)
  for (const el of controls) {
    const named = el.getAttribute('aria-label') || el.labels?.length || el.getAttribute('aria-labelledby')
    expect(named, el.outerHTML).toBeTruthy()
    expect(el.closest('[data-tipped]'), el.outerHTML).not.toBeNull()
  }
})

test('a slider drag is one undo step and shows its value with the unit', async () => {
  const { user, panel } = await openPanel()
  const shape = await section(user, panel, 'Shape')
  const radius = within(shape).getByRole('slider', { name: 'Corner radius' })
  for (const v of ['3', '6', '9']) fireEvent.input(radius, { target: { value: v } })
  expect(theme().tokens?.radius).toBeUndefined() // not committed mid-drag
  expect(within(shape).getByText('9px')).toBeInTheDocument()
  fireEvent.change(radius, { target: { value: '9' } })
  expect(theme().tokens?.radius).toBe('9px')
  act(() => useLibrary.getState().undo())
  expect(theme().tokens?.radius).toBeUndefined()
})

test('surface transparency under the floor shows the clamp issue', async () => {
  const { user, panel } = await openPanel()
  const bg = await section(user, panel, 'Background')
  const alpha = within(bg).getByRole('slider', { name: 'Surface opacity' })
  fireEvent.change(alpha, { target: { value: '0.3' } })
  expect(theme().tokens?.surfaceAlpha).toBe('0.3')
  expect(await within(bg).findByText(/Surface transparency limited to \d+% so text stays readable/)).toBeInTheDocument()
})

test('image URL field: http intranet address applies, javascript:/data: explain and stay out', async () => {
  const { user, panel } = await openPanel()
  const bg = await section(user, panel, 'Background')
  await user.selectOptions(within(bg).getByRole('combobox', { name: 'Background' }), 'image')
  expect(await hoverTip(user, within(bg).getByRole('textbox', { name: 'Image URL' }))).toMatch(/http:\/\/ or https:\/\//)
  for (const bad of ['javascript:alert(1)', 'data:image/png;base64,AAAA']) {
    const field = within(bg).getByRole('textbox', { name: 'Image URL' })
    await user.clear(field)
    await user.type(field, `${bad}{Enter}`)
    expect(await within(bg).findByRole('alert')).toHaveTextContent(/http:\/\/ or https:\/\//)
    expect(theme().background).toBeUndefined()
  }
  const field = within(bg).getByRole('textbox', { name: 'Image URL' })
  await user.clear(field)
  await user.type(field, 'http://intranet.test/bg.jpg{Enter}')
  await waitFor(() => expect(theme().background).toMatchObject({ kind: 'image', value: 'http://intranet.test/bg.jpg' }))
})

test('local background: device only, with inline errors', async () => {
  const { user, panel } = await openPanel()
  const bg = await section(user, panel, 'Background')
  await user.selectOptions(within(bg).getByRole('combobox', { name: 'Background' }), 'local')
  expect(within(bg).getByText('Images from this device stay on this device')).toBeInTheDocument()
  const input = within(bg).getByLabelText('Background image file')
  fireEvent.change(input, { target: { files: [new File(['x'], 'a.txt', { type: 'text/plain' })] } })
  expect(await within(bg).findByText('Use a PNG, JPEG, GIF, WebP or AVIF image')).toBeInTheDocument()
  const big = new File(['x'], 'big.png', { type: 'image/png' })
  Object.defineProperty(big, 'size', { value: 9 * 1024 * 1024 })
  fireEvent.change(input, { target: { files: [big] } })
  expect(await within(bg).findByText('Image is larger than 8 MB')).toBeInTheDocument()
  fireEvent.change(input, { target: { files: [new File([new Uint8Array([1, 2])], 'ok.png', { type: 'image/png' })] } })
  await waitFor(async () => expect((await getDeviceTheme())?.background).toMatchObject({ kind: 'local', value: expect.stringMatching(/^bg_/) }))
  expect(theme().background).toBeUndefined()
})

test('custom CSS Apply writes it and allows its exact hash on this device: no banner', async () => {
  act(() => useSources.setState({ sources: [{ id: 's_url', name: 'Team', kind: 'url', url: 'https://x.test/l.yaml' }], activeId: 's_url' }))
  const { user, panel } = await openPanel()
  const css = await section(user, panel, 'Custom CSS')
  expect(css).toHaveTextContent(/Only use CSS you trust/)
  await user.click(within(css).getByRole('textbox', { name: 'Custom CSS' }))
  await user.paste('a{color:red}')
  await user.click(within(css).getByRole('button', { name: 'Apply custom CSS' }))
  await waitFor(() => expect(theme().customCss).toBe('a{color:red}'))
  const hash = await cssHash(scopeCss(sanitizeCss('a{color:red}').css))
  expect(await get('device:css-allowed')).toEqual([hash])
  await act(async () => {})
  expect(screen.queryByRole('region', { name: 'Custom CSS' })).toBeNull()
})

test('presets: save current, then delete it', async () => {
  const { user, panel } = await openPanel()
  const pre = await section(user, panel, 'Presets')
  await user.type(within(pre).getByRole('textbox', { name: 'Preset name' }), 'Mine')
  await user.click(within(pre).getByRole('button', { name: 'Save current as preset' }))
  expect(theme().presets?.map((p) => p.name)).toEqual(['Mine'])
  await user.click(within(pre).getByRole('button', { name: 'Delete preset Mine' }))
  expect(theme().presets ?? []).toEqual([])
})

test('presets: import pasted YAML', async () => {
  const { user, panel } = await openPanel()
  const pre = await section(user, panel, 'Presets')
  await user.click(within(pre).getByRole('textbox', { name: "Paste a preset's YAML" }))
  await user.paste('name: Pasted\ntheme:\n  base: index-grid\n')
  await user.click(within(pre).getByRole('button', { name: 'Import pasted preset' }))
  expect(theme().presets?.map((p) => p.name)).toEqual(['Pasted'])
})
