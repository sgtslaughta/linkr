import { act } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { SAMPLE } from '../sample'
import { useLibrary } from '../store/library'
import { getDeviceTheme, setDeviceTheme } from './device'
import { setThemeField } from './edit'

const BAD = ['__proto__.polluted', 'constructor.prototype.polluted', 'layout.__proto__.polluted', 'prototype.polluted', 'tokens.constructor', '1bad', 'a..b', '']
const polluted = () => ({} as Record<string, unknown>).polluted

beforeEach(async () => {
  act(() => useLibrary.getState().load(structuredClone(SAMPLE)))
  await setDeviceTheme(null)
})
afterEach(() => vi.restoreAllMocks())

test('synced: unsafe paths are a no-op and never touch Object.prototype', () => {
  const before = useLibrary.getState().collection
  for (const p of BAD) act(() => void setThemeField(p, 'yes', 'synced'))
  expect(polluted()).toBeUndefined()
  expect(useLibrary.getState().collection).toBe(before)
  expect(useLibrary.getState().canUndo).toBe(false)
})

test('device: unsafe paths are a no-op and never touch Object.prototype', async () => {
  await setDeviceTheme({ mode: 'dark' })
  for (const p of BAD) await setThemeField(p, 'yes', 'device')
  expect(polluted()).toBeUndefined()
  expect(await getDeviceTheme()).toEqual({ mode: 'dark' })
})

test('device: round trip sets and deletes a field', async () => {
  await setThemeField('layout.density', 'compact', 'device')
  expect(await getDeviceTheme()).toEqual({ layout: { density: 'compact' } })
  await setThemeField('layout.density', undefined, 'device')
  expect(await getDeviceTheme()).toEqual({ layout: {} })
})

test('device: a storage failure is caught and logs no value', async () => {
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(() => {
    throw new Error('quota')
  })
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  await expect(setThemeField('tokens.accent', '#5EC2E7', 'device')).resolves.toBeUndefined()
  expect(JSON.stringify(warn.mock.calls)).not.toContain('#5EC2E7')
  expect(JSON.stringify(warn.mock.calls)).not.toContain('tokens.accent')
})
