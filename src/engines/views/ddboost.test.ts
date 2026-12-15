import { describe, expect, it } from 'vitest'
import type { DdBoost } from '@/types/facts'
import { minimalSystem, testCtx } from '../../test/deck'
import { ddboostView } from './ddboost'

const ctx = testCtx()
const { t } = ctx
const sysWith = (ddboost: DdBoost | undefined) => {
  const s = minimalSystem()
  return { ...s, analysis: { ...s.analysis, facts: { ...s.analysis.facts, ddboost } } }
}
const dd: DdBoost = {
  enabled: true,
  options: [{ name: 'fc', value: 'disabled' }],
  storageUnits: [{ name: 'SU-A', preCompGiB: 10, status: 'RW', user: 'u' }, { name: 'SU-B' }],
  ifgroups: [{ name: 'IG', status: 'enabled', interfaces: 2, clients: 3, replication: 0 }],
  clients: [{ name: 'c1', idle: 1, cpus: 8, memoryMiB: 1000, plugin: '7.1' }],
  maxConnections: 1885,
}

describe('ddboostView', () => {
  it('summarises status, units, clients and groups in tiles', () => {
    const v = ddboostView(sysWith(dd), ctx, 0)
    expect(v.id).toBe('s0-ddboost')
    expect(v.tiles.map((x) => x.value)).toEqual([t('storage.ddboost.state.enabled'), '2', '1', '1'])
    expect(v.tiles[0]?.tone).toBe('ok')
  })
  it('lists tables with n/a for missing cells and the connection ceiling as a fact', () => {
    const v = ddboostView(sysWith(dd), ctx, 0)
    expect(v.tables[0]?.rows[1]).toEqual([
      'SU-B',
      t('common.notAvailable'),
      t('common.notAvailable'),
      t('common.notAvailable'),
    ])
    expect(v.facts).toContainEqual({ label: t('storage.ddboost.maxConnections'), value: '1885' })
  })
  it('a disabled DD Boost is not green', () => {
    const v = ddboostView(sysWith({ ...dd, enabled: false }), ctx, 0)
    expect(v.tiles[0]?.tone).toBe('unknown')
  })
  it('without DDBoost facts: a note only', () => {
    const v = ddboostView(sysWith(undefined), ctx, 0)
    expect(v.tiles).toEqual([])
    expect(v.text).toEqual([t('storage.ddboost.none')])
  })
})
