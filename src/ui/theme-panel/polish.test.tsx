import { existsSync, readFileSync } from 'node:fs'
import { act, screen, waitFor, within } from '@testing-library/react'
import { del } from 'idb-keyval'
import { afterEach, beforeEach, expect, test } from 'vitest'
import { SAMPLE } from '../../sample'
import { useSources } from '../../storage/connect'
import { useLibrary } from '../../store/library'
import { useUrlTheme } from '../../theme/useTheme'
import { BUILTINS } from '../../theme/builtins'
import { openPanel, section } from './testkit'

const theme = () => useLibrary.getState().collection.settings.theme
const css = readFileSync('src/ui/theme/appearance.css', 'utf8')
const edit = (fn: Parameters<ReturnType<typeof useLibrary.getState>['edit']>[0]) => act(() => useLibrary.getState().edit(fn))

beforeEach(async () => {
  localStorage.clear()
  await del('device:theme')
  act(() => {
    useSources.setState({ ready: true, sources: [], activeId: null, sample: false })
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})
afterEach(() => {
  window.history.replaceState(null, '', '/')
  useUrlTheme.setState({ dropped: false })
})

test('R8: a failing theme default never warns', async () => {
  // No built-in default fails today, so make one fail: the panel must still stay quiet about it.
  const light = BUILTINS['catalog-number'].light
  const was = light.fg2
  light.fg2 = '#dddddd'
  try {
    edit((d) => void (d.settings.theme = { base: 'catalog-number', mode: 'light' }))
    const { user, panel } = await openPanel()
    const colors = await section(user, panel, 'Colors')
    expect(within(colors).getByRole('textbox', { name: 'Secondary text' })).toHaveValue('#DDDDDD')
    expect(colors.querySelector('.tp-hint.bad:not(:empty)')).toBeNull()
  } finally {
    light.fg2 = was
  }
})

test('R8: a changed color warns and names what it is checked against', async () => {
  edit((d) => void (d.settings.theme = { base: 'terminal-yellow', mode: 'light' }))
  const { user, panel } = await openPanel()
  const colors = await section(user, panel, 'Colors')
  const fg2 = within(colors).getByRole('textbox', { name: 'Secondary text' })
  await user.clear(fg2)
  await user.type(fg2, '#dddddd{Enter}')
  expect(await within(colors).findByText(/^Hard to read on Background: \d\.\d:1 \(needs 4\.5:1\)$/)).toBeVisible()
})

test('R8: a library color still warns while editing This device only', async () => {
  edit((d) => void (d.settings.theme = { base: 'catalog-number', mode: 'light', light: { fg2: '#dddddd' } }))
  const { user, panel } = await openPanel()
  await user.click(within(panel).getByRole('radio', { name: 'This device only' }))
  const colors = await section(user, panel, 'Colors')
  expect(within(colors).getByText(/^Hard to read on Background/)).toBeVisible()
})

test('every color, shape, background and theme-detail row says what it does', async () => {
  edit((d) => void (d.settings.theme.background = { kind: 'image', value: 'https://example.com/a.png' }))
  const { user, panel } = await openPanel()
  for (const name of ['Colors', 'Shape', 'Background', 'Theme details']) {
    const sec = await section(user, panel, name)
    for (const row of sec.querySelectorAll('.tp-row')) expect(row.querySelector('.tp-hint:not(.bad)')?.textContent, row.textContent!).toBeTruthy()
  }
  expect(within(panel).getByText(/Off: your edits change .* mode only/)).toBeVisible()
})

test('Theme details: renamed from Slots; Grid cell is off while Grid is None', async () => {
  edit((d) => void (d.settings.theme.slots = { grid: 'none' }))
  const { user, panel } = await openPanel()
  expect(within(panel).queryByText('Slots', { selector: 'summary' })).toBeNull()
  const sec = await section(user, panel, 'Theme details')
  expect(within(sec).getByRole('slider', { name: /Grid cell/ })).toBeDisabled()
  expect(within(sec).getByRole('option', { name: 'Color strip' })).toBeInTheDocument()
})

test('Background: solid hides image controls, shows a swatch; Dim reads in %', async () => {
  edit((d) => void (d.settings.theme.background = { kind: 'solid', value: '#dfe8f5' }))
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Background')
  expect(within(sec).queryByRole('slider', { name: /^Dim/ })).toBeNull()
  expect(within(sec).queryByRole('textbox', { name: 'Tint' })).toBeNull()
  expect(within(sec).getByRole('button', { name: 'Background color picker' })).toBeInTheDocument()
  expect(within(sec).getByText('100%')).toBeInTheDocument() // Surface opacity
  act(() => useLibrary.getState().edit((d) => void (d.settings.theme.background = { kind: 'image', value: 'https://example.com/a.png', dim: 0.2 })))
  expect(await within(sec).findByText('20%')).toBeInTheDocument()
  expect(within(sec).getByRole('textbox', { name: 'Tint' })).toHaveAttribute('placeholder', 'rgba(0,0,0,0.2)')
})

test('R11: a background behind opaque panels offers Set to 85%', async () => {
  edit((d) => void (d.settings.theme.background = { kind: 'solid', value: '#dfe8f5' }))
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Background')
  expect(within(sec).getByText('Panels cover the background. Lower Surface opacity to let it show through.')).toBeInTheDocument()
  await user.click(within(sec).getByRole('button', { name: 'Set to 85%' }))
  expect(theme().tokens?.surfaceAlpha).toBe('0.85')
  await waitFor(() => expect(within(sec).queryByRole('button', { name: 'Set to 85%' })).toBeNull())
})

test('R22: font fields are selects of bundled fonts, System and Other font…', async () => {
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Type')
  const text = within(sec).getByRole('combobox', { name: 'Text font' })
  expect(within(text).getByRole('option', { name: 'Manrope' })).toBeInTheDocument()
  expect(within(text).getByRole('option', { name: 'System' })).toBeInTheDocument()
  await user.selectOptions(text, 'Archivo')
  expect(theme().tokens?.sans).toBe("'Archivo', system-ui, sans-serif")
  await user.selectOptions(text, 'Other font…')
  const other = within(sec).getByRole('textbox', { name: 'Text font name' })
  await user.type(other, 'Comic Sans MS{Enter}')
  expect(theme().tokens?.sans).toBe('Comic Sans MS')
})

test('a font stack with its own fallbacks shows as Other font…, in full', async () => {
  edit((d) => void (d.settings.theme.tokens = { sans: "'Manrope', Arial, sans-serif" }))
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Type')
  expect(within(sec).getByRole('combobox', { name: 'Text font' })).toHaveValue('other')
  expect(within(sec).getByRole('textbox', { name: 'Text font name' })).toHaveValue("'Manrope', Arial, sans-serif")
})

test('Shape: the four view tokens have sliders that say where they apply, and Card width states what it sets (P1-127, P2-036)', async () => {
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Shape')
  for (const name of ['Spacing', 'Row height', 'Icon size', 'Border width']) expect(within(sec).getByRole('slider', { name: new RegExp(name) })).toBeInTheDocument()
  expect(within(sec).getByText(/in Table, Columns, Start and the sidebar$/)).toBeInTheDocument()
  expect(within(sec).getByText('Minimum card width; cards stretch to fill the row')).toBeInTheDocument()
})

test('R12: presets list only your own, with an intro and an Active mark', async () => {
  edit((d) => void (d.settings.theme = { base: 'p_demo', presets: [{ id: 'p_demo', name: 'Quiet blue', theme: { base: 'index-grid' } }] }))
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Presets')
  expect(within(sec).queryByRole('button', { name: /Apply preset Catalog Number/ })).toBeNull()
  expect(within(sec).getByText(/A preset saves a theme plus your changes/)).toBeInTheDocument()
  expect(within(sec).getByText('Active')).toBeInTheDocument()
  expect(within(sec).getByText("Paste a preset's YAML")).not.toHaveClass('sr-only')
})

test('custom CSS names the classes it can target, in plain words', async () => {
  const { user, panel } = await openPanel()
  const sec = await section(user, panel, 'Custom CSS')
  expect(within(sec).getByText(/\.tile/)).toBeInTheDocument()
  expect(within(sec).getByText(/Only use CSS you trust/)).toBeInTheDocument()
})

test('R14: the panel notes a group with its own look', async () => {
  edit((d) => void (d.groups[1].theme = { accent: '#e4002b' }))
  act(() => useLibrary.getState().select({ groupId: 'g_00000002', linkId: null }))
  const { panel } = await openPanel()
  expect(within(panel).getByText(/Dev has its own look/)).toBeInTheDocument()
})

test('?theme= marks the URL theme, says so, and Use my saved theme drops it', async () => {
  window.history.replaceState(null, '', '/?theme=index-grid')
  const { user, panel } = await openPanel()
  expect(within(panel).getByRole('radio', { name: /Index Grid/ })).toBeChecked()
  expect(within(panel).getByText("This page's address (?theme=index-grid) overrides your choice.")).toBeInTheDocument()
  await user.click(within(panel).getByRole('button', { name: 'Use my saved theme' }))
  expect(window.location.search).toBe('')
  await waitFor(() => expect(within(panel).getByRole('radio', { name: /Catalog Number/ })).toBeChecked())
  await waitFor(() => expect(document.documentElement.dataset.theme).toBe('catalog-number'))
})

test('hex reads uppercase, its hint is tied to the field, Reset at default leaves the tab order', async () => {
  const { user, panel } = await openPanel()
  const colors = await section(user, panel, 'Colors')
  const bg = within(colors).getByRole('textbox', { name: 'Background' })
  expect((bg as HTMLInputElement).value).toBe((bg as HTMLInputElement).value.toUpperCase())
  expect(bg.getAttribute('aria-describedby')).toBeTruthy()
  expect(within(colors).getByRole('button', { name: 'Reset Background to theme default' })).toHaveAttribute('tabindex', '-1')
})

test('panel CSS: readable chrome, ink range thumb, placeholders, scroll padding, no width reserve', () => {
  expect(css).toMatch(/\.tp-row > label[^}]*color: var\(--fg\)/)
  expect(css).toMatch(/input\[type='range'\][^}]*accent-color: var\(--fg\)/)
  expect(css).toMatch(/\.tp ::placeholder \{ color: var\(--fg-3\)/)
  expect(css).toMatch(/scroll-padding-top/)
  // the panel overlays the app at every width: no reserve of its width anywhere (user ruling over P2-018)
  expect(css).not.toMatch(/padding-right: 420px/)
})

test('no UK "colour" in the panel or settings', () => {
  for (const dir of ['src/ui/theme-panel', 'src/ui/settings']) {
    for (const f of ['fields.tsx', 'sections-look.tsx', 'sections-layout.tsx', 'sections-advanced.tsx', 'ThemePanel.tsx', 'SettingsPanel.tsx', 'sections-basic.tsx', 'sections-shared.tsx', 'sections.ts', 'TypesEditor.tsx', 'TagsEditor.tsx']) {
      if (!existsSync(`${dir}/${f}`)) continue
      const text = readFileSync(`${dir}/${f}`, 'utf8')
      expect(text.replace(/'colour-strip'/g, ''), f).not.toMatch(/colour/i) // the stored slot value keeps its spelling
    }
  }
})

test('the Both modes hint stays visible (no tooltip-only meaning)', async () => {
  const { user, panel } = await openPanel()
  await section(user, panel, 'Colors')
  expect(screen.getByText(/Off: your edits change/)).toBeVisible()
})
