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
  it('spaces % for fr/de only', () => {
    expect(makeFmt('de', createT('de')).pct(12, 0).replace(/\s/g, ' ')).toBe('12 %')
    expect(makeFmt('it', createT('it')).pct(12, 0)).toBe('12%')
  })
  it('switches GiB to TiB at 1024', () => {
    const v = fr.gib(2048)
    expect(v).toContain('2')
    expect(v).toContain('Tio')
    expect(en.gib(512)).toBe('512 GiB')
  })
  it('formats binary capacity', () => {
    expect(makeFmt('en', createT('en'), 'binary').gib(2048)).toBe('2.0 TiB')
    expect(makeFmt('en', createT('en'), 'binary').gib(512)).toBe('512 GiB')
  })
  it('formats decimal capacity', () => {
    const d = makeFmt('en', createT('en'), 'decimal')
    expect(d.gib(1024)).toBe('1.1 TB')
    expect(d.gib(931)).toMatch(/GB$/)
    expect(d.gib(932)).toMatch(/TB$/)
    expect(d.gib(undefined)).toBe('n/a')
    const f = makeFmt('fr', createT('fr'), 'decimal')
    expect(f.gib(1024)).toMatch(/To$/)
    expect(f.gib(100)).toMatch(/Go$/)
    expect(d.unit).toEqual({ small: 'GB', big: 'TB' })
    expect(d.big(1024)).toBeCloseTo(1.0995, 4)
    expect(d.small(1024)).toBeCloseTo(1099.5116, 4)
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
