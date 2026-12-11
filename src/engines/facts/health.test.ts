import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractAlerts, extractDiskStates, extractNvram, extractStability } from './health'

const load = (f: string) =>
  readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8')
const rich = parseAsup('asup-rich.txt', load('asup-rich.txt'))
const minimalText = load('asup-minimal.txt')
const minimal = parseAsup('asup-minimal.txt', minimalText)

describe('extractAlerts', () => {
  it('rich current', () => {
    const a = extractAlerts(rich, 'current')
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({
      id: 'p0-15835',
      postTime: 'Thu Nov 26 12:37:50 2026',
      severity: 'WARNING',
      class: 'SystemMaintenance',
      object: '',
      code: 'EVT-SPACE-00009',
    })
    expect(a[0]?.message.startsWith('EVT-SPACE-00009: Core dump capability')).toBe(true)
  })
  it('rich history is empty', () => {
    expect(extractAlerts(rich, 'history')).toEqual([])
  })
  it('minimal current', () => {
    const a = extractAlerts(minimal, 'current')
    expect(a).toHaveLength(1)
    expect(a[0]).toMatchObject({ code: 'EVT-REPL-00006', object: 'context=13' })
  })
})

describe('extractStability', () => {
  it('rich', () => {
    expect(extractStability(rich)).toEqual({
      reboots: 33,
      crashesLifetime: 16,
      crashesSinceBoot: 8,
      kernelErrorLines: [],
      pciErrorLines: [],
      recoveredReadErrors: [],
    })
  })
  it('recovered read errors from synthetic lines', () => {
    const text = minimalText.replace(
      '==========  CLUSTER NOT ENABLED  ==========',
      'Disk Read Error History\n-----------------------\n /dev/dm-5 Recovered Er: total=11 [0 0]\n /dev/dm-1 no error\n\n==========  CLUSTER NOT ENABLED  ==========',
    )
    expect(extractStability(parseAsup('m.txt', text)).recoveredReadErrors).toEqual([
      { device: 'dm-5', total: 11 },
    ])
  })
  it('absent sections', () => {
    expect(extractStability(minimal).recoveredReadErrors).toEqual([])
  })
})

describe('extractDiskStates / extractNvram', () => {
  it('disk states rich', () => {
    const d = extractDiskStates(rich)
    expect(d).toEqual({ inUse: 224, spare: 16, total: 240 })
    expect(d?.failed).toBeUndefined()
  })
  it('nvram rich', () => {
    expect(extractNvram(rich)).toEqual({
      errorsLine: '0 memory (0 uncorrectable), 0 PCI, 0 controller',
      batteryStatuses: ['ok'],
    })
  })
  it('absent', () => {
    expect(extractDiskStates(minimal)).toBeUndefined()
    expect(extractNvram(minimal)).toBeUndefined()
  })
})
