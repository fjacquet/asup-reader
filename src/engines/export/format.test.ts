import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { makeFmt } from './format'

const fr = makeFmt('fr', createT('fr'))
const en = makeFmt('en', createT('en'))

describe('makeFmt', () => {
  it('formats percentages per locale', () => {
    expect(fr.pct(87.44).replace(/\s/g, ' ')).toBe('87,4 %')
    expect(en.pct(87.44)).toBe('87.4%')
  })
  it('switches GiB to TiB at 1024', () => {
    const v = fr.gib(2048)
    expect(v).toContain('2')
    expect(v).toContain('TiB')
    expect(en.gib(512)).toBe('512 GiB')
  })
  it('formats factors and dates', () => {
    expect(en.factor(12.34)).toBe('12.3x')
    expect(en.date('2026-12-11')).toBe('2026-12-11')
  })
  it('returns n/a for undefined', () => {
    expect(en.num(undefined)).toBe('n/a')
    expect(fr.pct(undefined)).toBe('n/d')
    expect(en.gib(undefined)).toBe('n/a')
    expect(en.factor(undefined)).toBe('n/a')
    expect(en.date(undefined)).toBe('n/a')
  })
})
