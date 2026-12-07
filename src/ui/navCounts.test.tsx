import { act, render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Shell } from './Shell'

// P1-085: a nav count of 0 is marked, so a theme that inks the active count in its accent leaves 0 quiet.
test('nav counts of 0 carry data-zero; others do not', () => {
  const c = structuredClone(SAMPLE)
  c.settings.smart = [{ id: 's_1', name: 'Nothing yet', query: 'tag:nothing-has-this' }]
  act(() => useLibrary.getState().load(c))
  render(<Shell />)
  const count = (name: RegExp) => screen.getByRole('button', { name }).querySelector('.count')!
  expect(count(/^Nothing yet, smart collection/)).toHaveAttribute('data-zero')
  expect(count(/^Tag dev\/rust,/)).not.toHaveAttribute('data-zero')
  expect(document.querySelector('[data-tour=nav] .count[data-zero]')).not.toBeNull()
})
