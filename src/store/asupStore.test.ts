import { readFileSync } from 'node:fs'
import { strToU8 } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fiferBytes } from '@/test/fifer'
import { defaultLang, useAsupStore } from './asupStore'

const load = (name: string) => ({
  name,
  bytes: new Uint8Array(readFileSync(new URL(`../test/fixtures/${name}`, import.meta.url))),
})
const rich = load('asup-rich.txt')
const minimal = load('asup-minimal.txt')
const st = () => useAsupStore.getState()

beforeEach(() => st().reset())
afterEach(() => vi.unstubAllGlobals())

describe('defaultLang', () => {
  it.each([
    ['de-CH', 'de'],
    ['it-IT', 'it'],
    ['pt', 'en'],
  ])('%s -> %s', (language, lang) => {
    vi.stubGlobal('navigator', { language })
    expect(defaultLang()).toBe(lang)
  })
})

describe('asupStore', () => {
  it('builds a deck from a valid ASUP', () => {
    st().addFiles([rich])
    expect(st().deck?.systems.length).toBe(1)
  })
  it('dedupes the same file added twice', () => {
    st().addFiles([rich])
    st().addFiles([rich])
    expect(st().inputs.length).toBe(1)
    expect(st().result?.systems[0]?.snapshots.length).toBe(1)
    expect(st().result?.failedFiles.length).toBe(0)
  })
  it('keeps two different files with the same name and length', () => {
    const a = { name: 'a.txt', bytes: strToU8('aaaa') }
    const b = { name: 'a.txt', bytes: strToU8('bbbb') }
    st().addFiles([a])
    st().addFiles([b])
    expect(st().inputs.length).toBe(2)
  })
  it('dedupes an identical file twice in one batch', () => {
    st().addFiles([rich, { ...rich }])
    expect(st().inputs.length).toBe(1)
  })
  it('keeps a null deck and reports non-ASUP files', () => {
    st().addFiles([{ name: 'x.txt', bytes: strToU8('hello') }])
    expect(st().deck).toBeNull()
    expect(st().result?.failedFiles[0]?.reason).toBe('not-asup')
  })
  it('merges later drops with earlier ones', () => {
    st().addFiles([minimal])
    st().addFiles([rich])
    expect(st().inputs.length).toBe(2)
    const n = st().result?.systems.reduce((a, s) => a + s.snapshots.length, 0)
    expect(n).toBe(2)
  })
  it('setLang updates the deck', () => {
    st().addFiles([rich])
    st().setLang('en')
    expect(st().deck?.lang).toBe('en')
  })
  it('reset clears everything', () => {
    st().addFiles([rich])
    st().reset()
    expect(st().inputs.length).toBe(0)
    expect(st().deck).toBeNull()
  })

  it('builds a deck from a fifer export alone', () => {
    st().addFiles([{ name: 'x.xlsx', bytes: fiferBytes() }])
    expect(st().deck?.systems.length).toBe(1)
  })
})
