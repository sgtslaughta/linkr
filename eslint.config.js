import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

const EFFECT = 'CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/] > ArrowFunctionExpression.arguments[expression=true]:first-child'
const CALL = "CallExpression[callee.type='MemberExpression'][callee.property.name!='subscribe']"
const CHAIN = "ChainExpression:not([expression.callee.property.name='subscribe'])"
const EFFECT_MSG = 'An effect callback must not return a value by accident: use a block body, and return a cleanup function explicitly.'
const EFFECT_BODY = [
  `${EFFECT} > :matches(${CALL}, ${CHAIN}, AssignmentExpression, SequenceExpression, UnaryExpression[operator='void']).body`,
  `${EFFECT} > ConditionalExpression.body > :matches(${CALL}, ${CHAIN})`,
].map((selector) => ({ selector, message: EFFECT_MSG }))

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.*'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      // An effect's concise body is its cleanup: a DOM or store call there (scrollIntoView returns a Promise in
      // Chromium) becomes a "cleanup" React calls and crashes on (C1). Write a block body; return a cleanup explicitly.
      // `.subscribe(…)` / `?.subscribe(…)` return their unsubscribe, so they may stay concise.
      'no-restricted-syntax': ['error', ...EFFECT_BODY],
    },
  },
)
