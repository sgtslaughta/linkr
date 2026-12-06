import { formatYaml } from './yamlFormat'

describe('formatYaml', () => {
  it('re-indents to 2 spaces and keeps comments', () => {
    const src = '# top\ngroups:\n    - name: Dev   # the dev group\n      links:\n          - url: https://a.example\n'
    const r = formatYaml(src)
    expect(r).toEqual({
      ok: true,
      text: '# top\ngroups:\n  - name: Dev # the dev group\n    links:\n      - url: https://a.example\n',
    })
  })
  it('keeps long lines unwrapped', () => {
    const long = 'x'.repeat(200)
    const r = formatYaml(`note: ${long} ${long}\n`)
    expect(r.ok && r.text).toBe(`note: ${long} ${long}\n`)
  })
  it('refuses invalid YAML with the parser message', () => {
    const r = formatYaml('groups: [a\n')
    expect(r.ok).toBe(false)
    expect(!r.ok && r.error).toMatch(/line/)
  })
})
