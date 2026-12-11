import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { Certificate, Facts, Projection } from '@/types/facts'
import { evaluateFindings } from './evaluate'
import { RULES } from './rules'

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
    {
      name: 'ethMa',
      rxDropped: 262081,
      rxPackets: 71992822947,
      txPackets: 15344314359,
      mtu: 9000,
      linkUp: true,
      adminUp: true,
    },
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
      'security.retentionLock',
      'security.encryption',
      'security.ddboostReplEncryption',
      'security.mfa',
      'security.insecureServices',
    ])
    expect(f[0]?.level).toBe('orange')
    expect(f[1]).toMatchObject({ level: 'orange', subject: '2.1', value: '432' })
    expect(f[2]).toMatchObject({ level: 'orange', value: '8' })
    expect(f[3]?.subject).toBe('ethMb')
    expect(f[4]?.level).toBe('red')
    expect(f[8]?.value).toBe('scp')
  })

  it('network.linkDown only for configured (UP) ports', () => {
    const f = (adminUp?: boolean): Facts => ({
      ...empty(),
      ports: [{ name: 'eth1', linkUp: false, adminUp }],
    })
    expect(levels(f(undefined))).toEqual([])
    expect(levels(f(false))).toEqual([])
    expect(levels(f(true))).toEqual(['orange'])
  })

  it('network.drops uses a ratio when packets are known', () => {
    const f = (rxDropped: number, rxPackets?: number): Facts => ({
      ...empty(),
      ports: [{ name: 'e', rxDropped, rxPackets, txPackets: rxPackets && 0 }],
    })
    expect(levels(f(100, 1_000_000))).toEqual([])
    const [hit] = evaluateFindings(f(200, 1_000_000), undefined, now)
    expect(hit?.value).toBe('200 dropped (0.02%), 0 errors')
    expect(levels(f(5000))).toEqual(['orange'])
  })

  it('replication.disabled aggregates disabled contexts and skips replication.state', () => {
    const facts: Facts = {
      ...empty(),
      replication: [
        { ctx: 1, enabled: false, state: 'disabled' },
        { ctx: 2, error: 'Disabled by admin' },
        { ctx: 3, enabled: true, error: 'No Error', state: 'Normal' },
        { ctx: 4, error: 'broken' },
      ],
    }
    const f = evaluateFindings(facts, undefined, now)
    expect(f.map((x) => [x.ruleId, x.level, x.value])).toEqual([
      ['replication.state', 'red', 'broken'],
      ['replication.disabled', 'orange', '2 contexts'],
    ])
  })

  it('every emitted ruleId exists in RULES', () => {
    const src = readFileSync(new URL('./evaluate.ts', import.meta.url), 'utf8')
    const ids = [...src.matchAll(/add\(\s*'([^']+)'/g)].map((m) => m[1])
    expect(ids.length).toBeGreaterThan(20)
    for (const id of ids) expect(RULES.map((r) => r.id)).toContain(id)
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
