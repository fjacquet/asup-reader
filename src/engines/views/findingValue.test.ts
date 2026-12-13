import { describe, expect, it } from 'vitest'
import { makeFmt } from '@/engines/export/format'
import { createT } from '@/i18n'
import type { Lang, Units } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { findingValue } from './helpers'

const lic: Finding = {
  ruleId: 'capacity.license',
  category: 'operations',
  focus: 'capacity',
  level: 'orange',
  subject: 'system',
  value: '20480 GiB > 10 TiB',
  source: 's',
  license: { sizeGiB: 20480, tierGiB: 10240 },
}
const show = (lang: Lang, units: Units) => findingValue(lic, makeFmt(lang, createT(lang), units))

describe('findingValue', () => {
  it('follows units and language for the license finding', () => {
    expect(show('en', 'binary')).toBe('20.0 TiB > 10.0 TiB')
    expect(show('fr', 'binary')).toContain('Tio')
    expect(show('fr', 'binary')).not.toContain('TiB')
    expect(show('de', 'binary')).toContain('TiB')
    expect(show('it', 'binary')).toContain('TiB')
    expect(show('fr', 'decimal')).toMatch(/22,0 To > 11,0 To/)
    expect(show('en', 'decimal')).toBe('22.0 TB > 11.0 TB')
  })
  it('passes other findings through', () => {
    expect(
      findingValue({ ...lic, license: undefined, value: '5x' }, makeFmt('en', createT('en'))),
    ).toBe('5x')
  })
})
