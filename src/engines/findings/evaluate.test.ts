import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { SnapshotDigest } from '@/types/asup'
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
      'security.encryption',
      'security.ddboostReplEncryption',
      'security.mfa',
      'security.insecureServices',
    ])
    expect(f[0]?.level).toBe('orange')
    expect(f[1]).toMatchObject({ level: 'orange', subject: '2.1', value: '432' })
    expect(f[2]).toMatchObject({ level: 'orange', value: '8' })
    expect(f[3]?.subject).toBe('ethMb')
    expect(f[7]?.value).toBe('scp')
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
      expansions: [],
      windowDays: 90,
      dateFull: d === undefined ? undefined : iso(plusDays(d)).slice(0, 10),
    })
    expect(levels(empty(), proj(100))).toEqual(['red'])
    expect(levels(empty(), proj(300))).toEqual(['orange'])
    expect(levels(empty(), proj(undefined))).toEqual([])
    expect(levels(empty(), undefined)).toEqual([])
  })
})

describe('resilience and health rules', () => {
  const ids = (f: Facts, h?: { digests: SnapshotDigest[] }) =>
    evaluateFindings(f, undefined, now, h).filter((x) =>
      /^(protection|immutability)\.|replication\.lag|singleSwitch|sectorTrend|cleaningBehind/.test(
        x.ruleId,
      ),
    )
  const mt = (o: object): Facts => ({
    ...empty(),
    mtrees: [
      {
        path: '/data/col1/a',
        lockMode: 'none',
        replicated: false,
        snapshots: { total: 0, notExpired: 0, expired: 0 },
        ...o,
      },
    ],
  })

  it('flags an unprotected mtree only when all three are known', () => {
    expect(ids(mt({})).map((x) => [x.ruleId, x.level, x.subject])).toEqual([
      ['protection.unprotectedMtree', 'orange', '/data/col1/a'],
    ])
    expect(ids(mt({ replicated: 'unknown' }))).toEqual([])
    expect(ids(mt({ lockMode: undefined }))).toEqual([])
    expect(ids(mt({ snapshots: undefined }))).toEqual([])
    expect(ids(mt({ snapshots: { total: 1, notExpired: 1, expired: 0 } }))).toEqual([])
  })

  const repl = (lag: number | undefined, enabled = true): Facts => ({
    ...empty(),
    replication: [
      { ctx: 3, enabled, mode: 'mtree', destination: 'dd2:/x' },
    ] as Facts['replication'],
    replicationDetail: {
      rows: [
        { ctx: 3, date: '2026-12-10', lagHours: 500 },
        { ctx: 3, date: '2026-12-11', lagHours: lag },
        { ctx: 3, date: '2026-12-09', lagHours: 500 },
      ],
    },
  })
  it('grades replication lag on the latest row of enabled contexts', () => {
    expect(ids(repl(24)).length).toBe(0)
    expect(ids(repl(25)).map((x) => [x.level, x.value])).toEqual([['orange', '25 h']])
    expect(ids(repl(72)).map((x) => x.level)).toEqual(['orange'])
    expect(ids(repl(80)).map((x) => x.level)).toEqual(['red'])
    expect(ids(repl(undefined))).toEqual([])
    expect(ids(repl(80, false))).toEqual([])
  })

  it('flags missing immutability only with data showing zero', () => {
    const f = (i?: Facts['immutability']): Facts => ({ ...empty(), immutability: i })
    expect(ids(f({ governanceMtrees: 0, complianceMtrees: 0 })).map((x) => x.ruleId)).toEqual([
      'immutability.none',
    ])
    expect(ids(f({ governanceMtrees: 0 }))).toEqual([])
    expect(ids(f({ governanceMtrees: 1, complianceMtrees: 0 }))).toEqual([])
    expect(ids(f())).toEqual([])
  })

  const net = (neighbors: { port: string; sysName?: string }[]): Facts => ({
    ...empty(),
    network: { aggregates: [{ name: 'veth0', members: ['eth4a', 'eth4b'] }], neighbors },
  })
  it('flags aggregates cabled to a single switch', () => {
    const n = (a?: string, b?: string) => [
      { port: 'eth4a', sysName: a },
      { port: 'eth4b', sysName: b },
    ]
    expect(ids(net(n('sw1', 'sw1'))).map((x) => x.subject)).toEqual(['veth0'])
    expect(ids(net(n('sw1', 'sw2')))).toEqual([])
    expect(ids(net(n('sw1', undefined)))).toEqual([])
    expect(ids(net([{ port: 'eth4a', sysName: 'sw1' }]))).toEqual([])
  })

  const dg = (date: string, reallocated: { disk: string; sectors: number }[]) =>
    ({ date, reallocated }) as SnapshotDigest
  it('flags growing reallocated sectors over the window of the last digest', () => {
    const grow = [
      dg('2026-09-01', [{ disk: '1.1', sectors: 9 }]),
      dg('2026-11-20', [{ disk: '1.1', sectors: 5 }]),
      dg('2026-12-10', [{ disk: '1.1', sectors: 6 }]),
    ]
    expect(ids(empty(), { digests: grow }).map((x) => [x.ruleId, x.subject])).toEqual([
      ['disk.sectorTrend', '1.1'],
    ])
    const edge = [
      dg('2026-09-11', [{ disk: '1.1', sectors: 1 }]),
      dg('2026-12-10', [{ disk: '1.1', sectors: 2 }]),
    ]
    expect(ids(empty(), { digests: edge }).map((x) => x.subject)).toEqual(['1.1'])
    const flat = [
      dg('2026-11-20', [{ disk: '1.1', sectors: 5 }]),
      dg('2026-12-10', [{ disk: '1.1', sectors: 5 }]),
    ]
    expect(ids(empty(), { digests: flat })).toEqual([])
    expect(ids(empty(), { digests: [grow[2] as SnapshotDigest] })).toEqual([])
    expect(ids(empty())).toEqual([])
  })

  it('flags cleaning behind above 15 % of used', () => {
    const c = (cleanableGiB?: number): Facts => ({
      ...empty(),
      capacity: { sizeGiB: 1000, usedGiB: 100, availGiB: 900, usedPct: 10, cleanableGiB },
    })
    expect(ids(c(16)).map((x) => x.ruleId)).toEqual(['capacity.cleaningBehind'])
    expect(ids(c(15))).toEqual([])
    expect(ids(c())).toEqual([])
  })
})
