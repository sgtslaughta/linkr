import { readFileSync } from 'node:fs'
import { render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { GoLinksSetup } from './GoLinksSetup'

test('the Import dialog writes its browser paths the same way (one convention)', () => {
  const src = readFileSync('src/ui/ImportDialog.tsx', 'utf8')
  expect(src).not.toContain('▸')
  expect(src).toContain('<Path steps={steps} />')
})

afterEach(() => vi.restoreAllMocks())

test('menu paths use the → arrow for the eye only, never ▸', () => {
  const { container } = render(<GoLinksSetup />)
  expect(container.textContent).not.toContain('▸')
  const arrows = [...container.querySelectorAll('.go-steps [aria-hidden]')].filter((el) => el.textContent === ' → ')
  expect(arrows.length).toBeGreaterThan(4)
})

test('Safari points to the palette shortcut of this platform: Ctrl+K off a Mac, ⌘K on one', () => {
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32')
  const { unmount } = render(<GoLinksSetup />)
  expect(screen.getByText(/Safari doesn't support/).querySelector('kbd')).toHaveTextContent('Ctrl+K')
  unmount()
  vi.spyOn(navigator, 'platform', 'get').mockReturnValue('MacIntel')
  render(<GoLinksSetup />)
  expect(screen.getByText(/Safari doesn't support/).querySelector('kbd')).toHaveTextContent('⌘K')
})
