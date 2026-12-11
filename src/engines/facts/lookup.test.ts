import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { findSubsection, num, parseKeyValues, parseRegistry } from './lookup'

const snap = parseAsup(
  'asup-rich.txt',
  readFileSync(new URL('../../test/fixtures/asup-rich.txt', import.meta.url), 'utf8'),
)

describe('lookup', () => {
  it('findSubsection', () => {
    expect(findSubsection(snap, 'Licenses')).toBeDefined()
    expect(findSubsection(snap, 'Nope')).toBeUndefined()
  })
  it('num', () => {
    expect(num('1,234.5')).toBe(1234.5)
    expect(num('58%')).toBe(58)
    expect(num('105.3x')).toBe(105.3)
    expect(num('-651')).toBe(-651)
    expect(num('-')).toBeUndefined()
    expect(num('n/a')).toBeUndefined()
    expect(num('')).toBeUndefined()
    expect(num(undefined)).toBeUndefined()
  })
  it('parseKeyValues', () => {
    expect(
      parseKeyValues([
        'Valid Until:         Fri Sep 03 13:50:31 2027',
        'System availability                                     99.966%',
      ]),
    ).toEqual({
      'Valid Until': 'Fri Sep 03 13:50:31 2027',
      'System availability': '99.966%',
    })
  })
  it('parseRegistry', () => {
    const r = parseRegistry(snap)
    expect(r['config_master.services.scp']).toBe('true')
    expect(r['security.mfa.enforce_flag']).toBe('false')
  })
})
