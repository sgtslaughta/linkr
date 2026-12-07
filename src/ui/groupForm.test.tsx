import { act, render, screen } from '@testing-library/react'
import { GroupForm } from './GroupForm'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'

beforeEach(() => act(() => useLibrary.getState().load(structuredClone(SAMPLE))))

test('Edit group names the group, and the color field says what it colors', () => {
  render(<GroupForm groupId="g_00000002" onClose={() => {}} />)
  screen.getByRole('dialog', { name: 'Edit group: Dev' })
  const color = screen.getByLabelText('Label color')
  expect(color).toHaveAttribute('placeholder', '#RRGGBB')
  expect(color).toHaveAccessibleDescription(/Dot beside the group in the sidebar/)
})
