import { act, render, screen } from '@testing-library/react'
import { useSources } from '../../storage/connect'
import { SourceList } from './SourceList'

afterEach(() => act(() => useSources.setState({ sources: [], activeId: null })))

test('a source’s actions sit behind a button that says Options, not a bare ⋯', () => {
  act(() => useSources.setState({ ready: true, sources: [{ id: 's1', name: 'Home', kind: 'idb' }], activeId: null }))
  render(<SourceList onDone={() => {}} onPanel={() => {}} />)
  const b = screen.getByRole('button', { name: 'Options for Home' })
  expect(b).toHaveTextContent('Options')
})
