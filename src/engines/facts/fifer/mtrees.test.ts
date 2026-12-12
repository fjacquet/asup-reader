import { tbToGiB } from '@engines/parser/fifer'
import { describe, expect, it } from 'vitest'
import { FIFER_DEFAULT } from '@/test/fifer'
import type { FiferExport } from '@/types/fifer'
import { extractMtrees, extractReplication } from './mtrees'

const exp = (over: FiferExport['sheets'] = {}): FiferExport =>
  ({ fileName: 'x.xlsx', sheets: { ...FIFER_DEFAULT, ...over } }) as FiferExport

describe('extractMtrees', () => {
  const [backup, locked] = extractMtrees(exp())

  it('reads an unlocked mtree with 24h and 7d windows', () => {
    expect(backup?.path).toBe('backup')
    expect(backup?.preCompGiB).toBeCloseTo(tbToGiB(10))
    expect(backup?.status).toBe('RW')
    expect(backup?.retentionLock).toBe('disabled (never enabled)')
    expect(backup?.retentionLockEnabled).toBe(false)
    expect(backup?.snapshots).toEqual({ total: 0, notExpired: 0, expired: 0 })
    expect(backup?.comp24h?.preCompGiB).toBeCloseTo(tbToGiB(1))
    expect(backup?.comp24h?.postCompGiB).toBeCloseTo(tbToGiB(0.01))
    expect(backup?.comp7d?.preCompGiB).toBeCloseTo(tbToGiB(7))
    expect(backup?.comp7d?.postCompGiB).toBeCloseTo(tbToGiB(0.07))
    for (const w of [backup?.comp24h, backup?.comp7d])
      expect(w).toMatchObject({ globalFactor: 50, localFactor: 2, totalFactor: 100 })
  })

  it('reads a locked mtree with blank windows', () => {
    expect(locked?.retentionLockEnabled).toBe(true)
    expect(locked?.snapshots).toEqual({ total: 3, notExpired: 2, expired: 1 })
    expect(locked?.comp24h).toBeUndefined()
    expect(locked?.comp7d).toBeUndefined()
  })

  it('leaves N/A retention and partial snapshots unknown', () => {
    const rows = FIFER_DEFAULT.Mtrees as string[][]
    const row = [...(rows[2] as string[])]
    row[3] = 'N/A'
    row[6] = 'N/A'
    const [m] = extractMtrees(exp({ Mtrees: [rows[0] as string[], row] }))
    expect(m?.retentionLock).toBeUndefined()
    expect(m?.retentionLockEnabled).toBeUndefined()
    expect(m?.snapshots).toBeUndefined()
  })

  it('returns [] for an empty sheet', () => {
    expect(extractMtrees(exp({ Mtrees: [] }))).toEqual([])
  })
})

describe('extractReplication', () => {
  it('maps contexts, connectionHost being the remote side', () => {
    const [a, b] = extractReplication(exp())
    expect(a).toEqual({
      ctx: 1,
      mode: 'destination',
      destination: '/data/col1/b',
      connectionHost: 'src-host',
      enabled: true,
      encryption: false,
      state: 'normal',
      error: undefined,
      connection: 'idle since Fri Dec 11 06:35:10',
    })
    expect(b).toMatchObject({
      mode: 'source',
      connectionHost: 'dst-host',
      enabled: false,
      encryption: true,
      error: 'some error',
    })
  })

  it('leaves connectionHost unknown when the mode is blank', () => {
    const [header = []] = FIFER_DEFAULT['Mtree Replication'] ?? []
    const row = header.map((h) => (h === 'Context' ? '1' : h === 'Source Host' ? 'x' : ''))
    const [r] = extractReplication(exp({ 'Mtree Replication': [header, row] }))
    expect(r?.connectionHost).toBeUndefined()
  })

  it('returns [] for an empty sheet', () => {
    expect(extractReplication(exp({ 'Mtree Replication': [] }))).toEqual([])
  })
})
