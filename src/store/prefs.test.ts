import { afterEach, describe, expect, it, vi } from 'vitest'
import { loadPrefs, type Prefs, savePrefs } from './prefs'

const fb: Prefs = { theme: 'auto', lang: 'fr', units: 'binary' }
const stub = (entry?: string) =>
  vi.stubGlobal('localStorage', {
    getItem: () => entry ?? null,
    setItem: () => {
      throw new Error('quota')
    },
  })
afterEach(() => vi.unstubAllGlobals())

describe('prefs', () => {
  it('falls back without an entry', () => {
    stub()
    expect(loadPrefs(fb)).toEqual(fb)
  })
  it('falls back on corrupt JSON', () => {
    stub('{bad json')
    expect(loadPrefs(fb)).toEqual(fb)
  })
  it('falls back per field on an invalid lang', () => {
    stub('{"lang":"xx","theme":"dark"}')
    expect(loadPrefs(fb)).toEqual({ ...fb, theme: 'dark' })
  })
  it('falls back on an invalid theme', () => {
    stub('{"theme":"blue"}')
    expect(loadPrefs(fb)).toEqual(fb)
  })
  it('falls back when storage is missing', () => {
    vi.stubGlobal('localStorage', undefined)
    expect(loadPrefs(fb)).toEqual(fb)
  })
  it('savePrefs swallows storage errors', () => {
    stub()
    expect(() => savePrefs(fb)).not.toThrow()
  })
})
