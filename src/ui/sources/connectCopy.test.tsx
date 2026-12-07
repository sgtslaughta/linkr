import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import { HELP_TOPICS } from '../../help/topics'
import { emptyForm, type AddKind } from '../sourceForm'
import { KindFields, tokenPage } from './ConnectFields'

const fields = (kind: AddKind) => render(<KindFields f={{ ...emptyForm, kind }} set={() => () => {}} errors={{}} />)

test('100: the GitHub repo step links to the token page and says the repository must exist', () => {
  fields('github-file')
  expect(screen.getByRole('link', { name: 'Open the token page' })).toHaveAttribute('href', expect.stringContaining('personal-access-tokens/new'))
  expect(screen.getByText('It must already exist; it can be private.')).toBeInTheDocument()
})

test('102: the GitLab wizard and help use the same terms', () => {
  fields('gitlab-file')
  expect(screen.getByLabelText('GitLab address')).toBeInTheDocument()
  expect(screen.getByLabelText('Project ID or path')).toBeInTheDocument()
  const help = HELP_TOPICS.find((t) => t.id === 'storage-gitlab')!.body
  expect(help).toContain('GitLab address')
  expect(help).toContain('Project ID or path')
  expect(help).not.toMatch(/numeric project ID|^- Instance/m)
})

test('the GitLab token page follows the address; non-https gets none', () => {
  expect(tokenPage('gitlab-file', 'https://gitlab.example.com/')).toBe('https://gitlab.example.com/-/user_settings/personal_access_tokens')
  expect(tokenPage('gitlab-snippet', '')).toBe('https://gitlab.com/-/user_settings/personal_access_tokens')
  expect(tokenPage('gitlab-file', 'http://x')).toBeNull()
  expect(tokenPage('s3', '')).toBeNull()
})
