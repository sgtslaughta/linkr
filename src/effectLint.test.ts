import { ESLint } from 'eslint'

// C1: an effect's concise body is its cleanup; eslint.config.js forbids returning a call result by accident.
const lint = async (effect: string) => {
  const src = `import { useEffect } from 'react'\ndeclare const c: boolean, el: HTMLElement, s: { subscribe(f: () => void): () => void }, f: () => void\nexport function A() {\n  ${effect}\n  return null\n}\n`
  const [r] = await new ESLint().lintText(src, { filePath: 'src/effectLintProbe.tsx' })
  return r.messages.filter((m) => m.ruleId === 'no-restricted-syntax').length
}

test.each([
  ['useEffect(() => el.scrollIntoView(), [])', 1],
  ['useEffect(() => el?.focus(), [])', 1],
  ['useEffect(() => void el.focus(), [])', 1],
  ['useEffect(() => (c ? el.focus() : undefined), [c])', 1],
  ['useEffect(() => s.subscribe(f), [])', 0],
  ['useEffect(() => s?.subscribe(f), [])', 0],
  ['useEffect(() => {\n    el.focus()\n  }, [])', 0],
])('%s → %i', async (effect, n) => {
  expect(await lint(effect)).toBe(n)
}, 30000)
