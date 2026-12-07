import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Shell } from './Shell'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { Wizard } from './sources/Wizard'

beforeEach(() => {
  act(() => {
    useLibrary.getState().load(structuredClone(SAMPLE))
    useLibrary.getState().select({ groupId: null, linkId: null })
  })
})

async function openForm() {
  const user = userEvent.setup()
  render(<Shell />)
  await user.click(within(screen.getByRole('navigation', { name: 'Library' })).getByRole('treeitem', { name: /^Dev\b/ }))
  await user.click(screen.getByRole('button', { name: 'Add link' }))
  return { user, form: screen.getByRole('dialog', { name: 'Add link' }) }
}

test('LinkForm: a verdict shows on blur, links to its field, and its fix button applies the value', async () => {
  const { user, form } = await openForm()
  const url = within(form).getByLabelText('URL')
  await user.type(url, 'example.com')
  expect(url).not.toHaveAttribute('aria-invalid', 'true')
  await user.tab()
  expect(url).toHaveAttribute('aria-invalid', 'true')
  const msg = within(form).getByText('Add https:// to the start')
  expect(url.getAttribute('aria-describedby')).toBe(msg.id)
  await user.click(within(form).getByRole('button', { name: 'Use https://example.com' }))
  expect(url).toHaveValue('https://example.com')
  expect(url).not.toHaveAttribute('aria-invalid', 'true')
  expect(within(form).queryByText('Add https:// to the start')).toBeNull()
})

test('LinkForm: once an error shows it follows typing; submit focuses the first wrong field', async () => {
  const { user, form } = await openForm()
  const short = within(form).getByLabelText('Short name')
  await user.type(short, 'Rust Docs')
  await user.tab()
  expect(within(form).getByText('Use lowercase letters, numbers, - or _ only')).toBeInTheDocument()
  await user.clear(short)
  await user.type(short, 'ok')
  expect(within(form).queryByText('Use lowercase letters, numbers, - or _ only')).toBeNull()
  await user.click(within(form).getByRole('button', { name: 'Save' }))
  await act(() => new Promise((r) => setTimeout(r, 5)))
  expect(within(form).getByLabelText('URL')).toHaveFocus()
  expect(within(form).getByText('Enter a URL')).toBeInTheDocument()
})

test('wizard: a pasted Gist URL is offered as its id; an odd token only warns', async () => {
  const user = userEvent.setup()
  render(<Wizard kind="gist" fresh onDone={() => {}} />)
  await user.click(screen.getByRole('radio', { name: /existing Gist/ }))
  const id = screen.getByLabelText('Gist ID')
  await user.type(id, 'https://gist.github.com/u/0123456789abcdef0123')
  await user.tab()
  await user.click(screen.getByRole('button', { name: 'Use 0123456789abcdef0123' }))
  expect(id).toHaveValue('0123456789abcdef0123')
  const token = screen.getByLabelText('GitHub token')
  await user.type(token, 'abc')
  await user.tab()
  expect(token).not.toHaveAttribute('aria-invalid', 'true')
  expect(token).toHaveAccessibleDescription(/GitHub tokens usually start with github_pat_ or ghp_/)
})
