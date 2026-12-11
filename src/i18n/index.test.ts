import { describe, expect, it } from 'vitest'
import { createT, resources } from './index'

function flatten(o: unknown, prefix = ''): string[] {
  if (typeof o !== 'object' || o === null) return [prefix]
  return Object.entries(o).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k))
}

describe('i18n', () => {
  it('fr and en have identical key sets', () => {
    expect(flatten(resources.fr.translation).sort()).toEqual(
      flatten(resources.en.translation).sort(),
    )
  })
  it('interpolates', () => {
    const s = createT('fr')('common.truncated', { shown: 5, total: 40, sheet: 'S1 X' })
    expect(s).toContain('5')
    expect(s).toContain('40')
    expect(s).toContain('S1 X')
  })
  it('has deck keys', () => {
    expect(createT('fr')('deck.title.capacityNow', { pct: '78 %' })).toContain('78 %')
    expect(createT('en')('deck.badge.sheet', { sheet: 'S1 X' })).toContain('S1 X')
  })
})
