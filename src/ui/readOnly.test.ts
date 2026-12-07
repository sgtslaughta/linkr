import { act, renderHook } from '@testing-library/react'
import { expect, test } from 'vitest'
import { FORMAT_VERSION, emptyCollection } from '../model/types'
import { useLibrary } from '../store/library'
import { LOCKED, READ_ONLY, READ_ONLY_NEWER, useReadOnlyWhy } from './readOnly'

test('the read-only reason: none when editable, Unlock when locked, newer only for a newer file', () => {
  const { result } = renderHook(() => useReadOnlyWhy())
  act(() => useLibrary.getState().load(emptyCollection()))
  expect(result.current).toBeNull()
  act(() => useLibrary.getState().load(emptyCollection(), true))
  expect(result.current).toBe(READ_ONLY)
  act(() => useLibrary.getState().setStatus('locked'))
  expect(result.current).toBe(LOCKED)
  act(() => (useLibrary.getState().setStatus('idle'), useLibrary.getState().load({ ...emptyCollection(), version: FORMAT_VERSION + 1 }, true)))
  expect(result.current).toBe(READ_ONLY_NEWER)
})
