import { readFileSync } from 'node:fs'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { fiferBytes } from '@/test/fifer'
import {
  excelDate,
  FiferParseError,
  fiferKv,
  fiferRows,
  looksLikeFifer,
  num,
  parseFifer,
  tbToGiB,
} from './fifer'

const asupText = readFileSync(new URL('../../test/fixtures/asup-minimal.txt', import.meta.url))

function reasonOf(fn: () => unknown) {
  try {
    fn()
  } catch (e) {
    if (e instanceof FiferParseError) return e.reason
  }
  return undefined
}

describe('helpers', () => {
  it('excelDate', () => {
    expect(excelDate(46023)).toBe('2026-01-01')
    expect(excelDate(46349)).toBe('2026-11-23')
  })
  it('tbToGiB', () => {
    expect(tbToGiB(1)).toBeCloseTo(931.32, 2)
  })
  it('num', () => {
    expect(num('1.5')).toBe(1.5)
    for (const s of ['N/A', 'n/a', '', 'None', 'abc', undefined]) expect(num(s)).toBeUndefined()
  })
})

describe('looksLikeFifer', () => {
  it('accepts a fifer workbook', () => expect(looksLikeFifer(fiferBytes())).toBe(true))
  it('rejects other input', () => {
    expect(looksLikeFifer(strToU8('hello'))).toBe(false)
    expect(looksLikeFifer(new Uint8Array(asupText))).toBe(false)
    const other = zipSync({
      'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="Systems"/></sheets></workbook>'),
    })
    expect(looksLikeFifer(other)).toBe(false)
  })
})

describe('parseFifer', () => {
  const exp = parseFifer('a.xlsx', fiferBytes())
  it('extracts identity', () => {
    expect(exp.identity).toEqual({
      serial: 'FIF0000000001',
      model: 'DD9900',
      ddosVersion: '8.3.1.20-1208918',
      hostname: 'dd-fifer-a',
      timeZone: 'Europe/Zurich',
      haEnabled: false,
      generatedOn: '2026-12-11 06:36:38',
      generatedEpoch: Math.floor(new Date('2026-12-11T06:36:38').getTime() / 1000),
    })
  })
  it('exposes sheets', () => {
    expect(fiferKv(exp, 'System Detail').Hostname).toBe('dd-fifer-a')
    expect(fiferRows(exp, 'Concerns')[0]?.Severity).toBe('High')
    expect(fiferRows(exp, 'No Such Sheet')).toEqual([])
    expect(fiferKv(exp, 'No Such Sheet')).toEqual({})
  })
  it('fails without a serial', () => {
    const bytes = fiferBytes({
      'System Detail': [
        ['Metric', 'Value'],
        ['Hostname', 'x'],
      ],
    })
    expect(reasonOf(() => parseFifer('a.xlsx', bytes))).toBe('no-identity')
  })
  it('fails on non-workbooks', () => {
    expect(reasonOf(() => parseFifer('a.xlsx', strToU8('x')))).toBe('unreadable')
  })
})
