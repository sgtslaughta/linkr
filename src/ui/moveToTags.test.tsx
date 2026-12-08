import { act, render, screen, within } from '@testing-library/react'
import { MoveToMenu } from './MoveToMenu'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

test('a row that can’t take a link says why on the row, not only in its tooltip', () => {
  const link = SAMPLE.groups[0].links[0]
  render(<MoveToMenu itemId={link.id} onClose={() => {}} />)
  expect(within(screen.getByRole('treeitem', { name: /Top level/ })).getByText('Links need a group')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Move' })).toHaveAttribute('aria-disabled', 'true') // still on its own group
})
