import 'vitest'

declare module 'vitest' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- declaration merging needs the same parameters as vitest and jest-dom
  interface Assertion<R, T> {
    /** `disabled` or `aria-disabled="true"`. */
    toBeOff(): R
  }
  interface AsymmetricMatchersContaining {
    toBeOff(): unknown
  }
}
