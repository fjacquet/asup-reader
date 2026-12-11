import { readFileSync } from 'node:fs'
import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import type { SystemHistory } from '@/types/asup'
import { ingestAsups } from './ingest'

const base = readFileSync('src/test/fixtures/asup-minimal.txt', 'utf8')
const variant = (serial: string, host: string, epoch: number) =>
  base
    .replaceAll('TST0000000001', serial)
    .replaceAll('dd-test-a', host)
    .replaceAll('1796967999', String(epoch))
const file = (name: string, text: string) => ({ name, bytes: strToU8(text) })

describe('ingestAsups', () => {
  it('groups two systems', () => {
    const r = ingestAsups([
      file('b.txt', variant('TST0000000002', 'dd-test-b', 1796967999)),
      file('a.txt', base),
    ])
    expect(r.systems.map((s) => s.latest.identity.hostname)).toEqual(['dd-test-a', 'dd-test-b'])
  })

  it('dedupes the same ASUP dropped twice', () => {
    const r = ingestAsups([file('a.txt', base), file('a2.txt', base)])
    expect(r.systems).toHaveLength(1)
    expect(r.systems[0]?.snapshots).toHaveLength(1)
  })

  it('dedupes an ASUP present loose and inside a zip', () => {
    const zip = zipSync({ 'a.txt': strToU8(base) })
    const r = ingestAsups([file('a.txt', base), { name: 'x.zip', bytes: zip }])
    expect(r.systems[0]?.snapshots).toHaveLength(1)
  })

  it('sorts snapshots and picks latest', () => {
    const r = ingestAsups([
      file('n.txt', base),
      file('o.txt', variant('TST0000000001', 'dd-test-a', 1796000000)),
    ])
    const s = r.systems[0] as SystemHistory
    expect(s.snapshots[0]?.identity.generatedEpoch).toBe(1796000000)
    expect(s.latest.identity.generatedEpoch).toBe(1796967999)
  })

  it('keeps going past non-ASUP files', () => {
    const r = ingestAsups([
      file('a.txt', base),
      { name: 'report.xlsx', bytes: zipSync({ 'xl/workbook.xml': strToU8('<x/>') }) },
      file('notes.pdf', '%PDF-1.7'),
    ])
    expect(r.systems).toHaveLength(1)
    expect(r.failedFiles).toEqual([
      { file: 'report.xlsx', reason: 'not-asup' },
      { file: 'notes.pdf', reason: 'not-asup' },
    ])
  })

  it('reports unreadable archives', () => {
    const zip = zipSync({ 'a.txt': strToU8(base) })
    const r = ingestAsups([{ name: 'bad.zip', bytes: zip.slice(0, 10) }])
    expect(r.failedFiles[0]).toMatchObject({ file: 'bad.zip', reason: 'unreadable' })
  })

  it('reports the Zod detail for no-identity', () => {
    const t = base
      .split('\n')
      .filter((l) => !/^(Telemetry-Serial:|SYSTEM_SERIALNO=)/.test(l))
      .join('\n')
    const r = ingestAsups([file('a.txt', t)])
    expect(r.failedFiles[0]?.reason).toBe('no-identity')
    expect(r.failedFiles[0]?.detail).toBeTruthy()
  })
})
