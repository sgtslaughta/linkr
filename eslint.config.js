import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.*'] },
  {
    files: ['**/*.{ts,tsx}'],
    extends: [js.configs.recommended, ...tseslint.configs.recommended, reactHooks.configs.flat.recommended],
    languageOptions: { globals: globals.browser },
    rules: {
      // An effect's concise body is its cleanup: a DOM or store call there (scrollIntoView returns a Promise in
      // Chromium) becomes a "cleanup" React calls and crashes on. Use a block body or `void`.
      'no-restricted-syntax': [
        'error',
        {
          selector:
            "CallExpression[callee.name=/^use(Layout|Insertion)?Effect$/] > ArrowFunctionExpression.arguments[expression=true]:first-child > :matches(CallExpression[callee.type='MemberExpression'][callee.property.name!='subscribe'], ChainExpression, AssignmentExpression, SequenceExpression).body",
          message: 'Effect callbacks must not return a value by accident: use a block body or `void` (only a cleanup function may be returned).',
        },
      ],
    },
  },
)
