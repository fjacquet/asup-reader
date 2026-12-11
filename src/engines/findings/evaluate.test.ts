import { describe, expect, it } from 'vitest'
import type { Certificate, Facts, Projection } from '@/types/facts'
import { evaluateFindings } from './evaluate'

const empty = (): Facts => ({
  consumptionDaily: [],
  consumptionWeekly: [],
  mtrees: [],
  alerts: [],
  alertsHistory: [],
  disks: [],
  enclosures: [],
  ports: [],
  routes: [],
  replication: [],
  perf: [],
  certificates: [],
  security: { servicesEnabled: [] },
  stability: { kernelErrorLines: [], pciErrorLines: [], recoveredReadErrors: [] },
})

const now = new Date('2026-12-11T12:00:00')
const plusDays = (d: number) => new Date(now.getTime() + d * 86_400_000)
const iso = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`
}
const levels = (f: Facts, p?: Projection) => evaluateFindings(f, p, now).map((x) => x.level)

const richLikeFacts = (): Facts => ({
  ...empty(),
  capacity: { sizeGiB: 1000, usedGiB: 580, availGiB: 420, usedPct: 58 },
  alerts: [
    { id: 'p0-15835', postTime: '', severity: 'WARNING', class: 'x', object: 'y', message: 'm' },
  ],
  disks: [{ id: '2.1', reallocatedSectors: 432, temperatureC: 29 }],
  stability: {
    kernelErrorLines: [],
    pciErrorLines: [],
    recoveredReadErrors: [],
    crashesSinceBoot: 8,
  },
  ports: [
    { name: 'ethMa', rxDropped: 262081, mtu: 9000, linkUp: true },
    { name: 'ethMb', rxDropped: 170222, linkUp: true },
  ],
  mtrees: [
    { path: '/data/col1/a', retentionLockEnabled: false },
    { path: '/data/col1/b', retentionLockEnabled: false },
  ],
  security: {
    encryptionEnabled: false,
    ddboostFileReplEncryption: false,
    mfaEnforced: false,
    servicesEnabled: ['https', 'scp', 'ssh'],
    tlsVersion: 'TLSv1.2',
  },
  certificates: [{ kind: 'https', subject: 'dd', validUntil: '2027-09-03T13:50:31' }],
  nvram: {
    batteryStatuses: ['ok'],
    errorsLine: '0 memory (0 uncorrectable), 0 PCI, 0 controller',
  },
  ntp: { enabled: true },
})

describe('evaluateFindings', () => {
  it('rich-like facts yield the expected findings in table order', () => {
    const f = evaluateFindings(richLikeFacts(), undefined, now)
    expect(f.map((x) => x.ruleId)).toEqual([
      'alerts.active',
      'disk.reallocated',
      'stability.crash',
      'network.drops',
      'network.drops',
      'security.retentionLock',
      'security.encryption',
      'security.ddboostReplEncryption',
      'security.mfa',
      'security.insecureServices',
    ])
    expect(f[0]?.level).toBe('orange')
    expect(f[1]).toMatchObject({ level: 'orange', subject: '2.1', value: '432' })
    expect(f[2]).toMatchObject({ level: 'orange', value: '8' })
    expect(f[3]?.subject).toBe('ethMa')
    expect(f[4]?.subject).toBe('ethMb')
    expect(f[5]?.level).toBe('red')
    expect(f[9]?.value).toBe('scp')
  })

  it('empty facts yield nothing', () => {
    expect(evaluateFindings(empty(), undefined, now)).toEqual([])
  })

  it('capacity.used boundaries', () => {
    const at = (usedPct: number): Facts => ({
      ...empty(),
      capacity: { sizeGiB: 1, usedGiB: 1, availGiB: 0, usedPct },
    })
    expect(levels(at(79.9))).toEqual([])
    expect(levels(at(80))).toEqual(['orange'])
    expect(levels(at(90))).toEqual(['red'])
  })

  it('disk temperature boundaries', () => {
    const at = (temperatureC: number): Facts => ({ ...empty(), disks: [{ id: '1', temperatureC }] })
    expect(levels(at(44))).toEqual([])
    expect(levels(at(45))).toEqual(['orange'])
    expect(levels(at(55))).toEqual(['red'])
  })

  it('certificate expiry relative to injected now', () => {
    const at = (d: number): Facts => ({
      ...empty(),
      certificates: [{ kind: 'https', subject: 'dd', validUntil: iso(plusDays(d)) } as Certificate],
    })
    expect(levels(at(29))).toEqual(['red'])
    expect(levels(at(89))).toEqual(['orange'])
    expect(levels(at(91))).toEqual([])
    expect(levels(at(-1))).toEqual(['red'])
  })

  it('projection relative to injected now', () => {
    const proj = (d: number | undefined): Projection => ({
      sizeGiB: 1,
      points: 2,
      fromDate: '',
      toDate: '',
      slopeGiBPerDay: 1,
      dateFull: d === undefined ? undefined : iso(plusDays(d)).slice(0, 10),
    })
    expect(levels(empty(), proj(100))).toEqual(['red'])
    expect(levels(empty(), proj(300))).toEqual(['orange'])
    expect(levels(empty(), proj(undefined))).toEqual([])
    expect(levels(empty(), undefined)).toEqual([])
  })
})
