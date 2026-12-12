import { describe, expect, it } from 'vitest'
import { splitKeyValues } from './keyValues'

describe('splitKeyValues', () => {
  it('takes runs of 2+ key/value lines, leaves the rest', () => {
    const r = splitKeyValues([
      'A=1',
      'B= x y',
      'prose line',
      'Since:   Aug 06',
      'System availability    99.9%',
    ])
    expect(r.pairs).toEqual([
      ['A', '1'],
      ['B', 'x y'],
    ])
    expect(r.rest).toEqual(['prose line', 'Since:   Aug 06', 'System availability    99.9%'])
  })
  it('keeps a single isolated Key: value line in rest', () => {
    const r = splitKeyValues(['hello', 'Mode: fast', 'bye'])
    expect(r.pairs).toEqual([])
    expect(r.rest).toEqual(['hello', 'Mode: fast', 'bye'])
  })
  it('pairs a run of colon lines', () => {
    expect(splitKeyValues(['Mode: fast', 'Size: 5']).pairs).toEqual([
      ['Mode', 'fast'],
      ['Size', '5'],
    ])
  })
})
