import { describe, expect, it } from 'vitest'
import type { Lang } from '@/types/deck'
import { toBig, toSmall, unitSymbols } from './units'

describe('units', () => {
  it('converts GiB to the small unit', () => {
    expect(toSmall(10, 'binary')).toBe(10)
    expect(toSmall(1024, 'decimal')).toBeCloseTo(1099.511627776, 9)
  })
  it('converts GiB to the big unit', () => {
    expect(toBig(2048, 'binary')).toBe(2)
    expect(toBig(1024, 'decimal')).toBeCloseTo(1.099511627776, 12)
  })
  it('names the symbols per language and system', () => {
    expect(unitSymbols('fr', 'binary')).toEqual({ small: 'Gio', big: 'Tio' })
    expect(unitSymbols('fr', 'decimal')).toEqual({ small: 'Go', big: 'To' })
    // 'it' joins Lang in T5; the cast keeps this test valid until then
    for (const l of ['en', 'de', 'it'] as Lang[]) {
      expect(unitSymbols(l, 'binary')).toEqual({ small: 'GiB', big: 'TiB' })
      expect(unitSymbols(l, 'decimal')).toEqual({ small: 'GB', big: 'TB' })
    }
  })
})
