import { describe, expect, it } from 'vitest'
import { FIFER_DEFAULT } from '@/test/fifer'
import type { FiferExport } from '@/types/fifer'
import { extractExtras } from './extras'

const exp = (over: FiferExport['sheets'] = {}): FiferExport =>
  ({ fileName: 'x.xlsx', sheets: { ...FIFER_DEFAULT, ...over } }) as FiferExport

describe('extractExtras', () => {
  const x = extractExtras(exp())

  it('reads customer and raw scores', () => {
    expect(x.customer).toBe('Test Customer')
    expect(x.scores).toEqual({ security: 0.2, operations: 0.55, configuration: 0.75, risk: 0.585 })
  })
  it('reads concerns in sheet order', () => {
    expect(x.concerns).toHaveLength(3)
    expect(x.concerns[0]).toEqual({
      category: 'Security',
      focus: 'Resilience',
      severity: 'High',
      deduction: 0.2,
      concern: 'No retention lock',
      details: 'Enable it',
    })
  })
  it('rounds cvss to one decimal', () => {
    expect(x.cves).toHaveLength(3)
    expect(x.cves[0]).toMatchObject({ id: 'CVE-2026-0001', cvss: 9.8 })
  })
  it('maps N/A lifecycle dates to undefined', () => {
    expect(x.lifecycle).toEqual({
      modelEndOfSupport: '2030-06-30',
      ddosEndOfSupport: '2027-06-30',
      contractStart: undefined,
      contractEnd: undefined,
    })
  })
  it('reads the trend', () => {
    expect(x.trend[0]).toEqual({ date: '2026-11-23', usedTB: 490, sizeTB: 1000, projectedTB: 495 })
  })
  it('lists topics not provided', () => {
    expect(x.notProvided).toEqual(['disks', 'enclosures', 'perf', 'alerts', 'stability', 'nvram'])
  })
  it('empty Concerns is not an error', () => {
    expect(extractExtras(exp({ Concerns: [] })).concerns).toEqual([])
  })
})
