import { describe, expect, it } from 'vitest'
import { parseTables } from './genericTable'

const usage = [
  'Active Tier:',
  'Resource            Size GiB     Used GiB   Avail GiB   Use%   Cleanable GiB*',
  '----------------   ---------   ----------   ---------   ----   --------------',
  '/data: pre-comp            -   72646640.0           -      -                -',
  '/data: post-comp   1216983.5     788920.9    428062.7    65%          15424.2',
  '----------------   ---------   ----------   ---------   ----   --------------',
  ' * Estimated based on last cleaning of 2026/12/09 09:52:02.',
]

describe('parseTables', () => {
  it('parses columns and ignores a one-span title line above the header', () => {
    expect(parseTables(usage)[0]?.columns).toEqual([
      'Resource',
      'Size GiB',
      'Used GiB',
      'Avail GiB',
      'Use%',
      'Cleanable GiB*',
    ])
  })
  it('parses rows until the closing separator', () => {
    const t = parseTables(usage)
    expect(t).toHaveLength(1)
    expect(t[0]?.rows).toHaveLength(2)
    expect(t[0]?.rows[1]).toEqual([
      '/data: post-comp',
      '1216983.5',
      '788920.9',
      '428062.7',
      '65%',
      '15424.2',
    ])
  })
  it('merges a two-line header', () => {
    const t = parseTables([
      '                Pre-Comp   Post-Comp',
      'Name               (GiB)       (GiB)',
      '-------------   ---------   ---------',
      'a                     10           1',
    ])
    expect(t[0]?.columns).toEqual(['Name', 'Pre-Comp (GiB)', 'Post-Comp (GiB)'])
  })
  it('last column runs to end of line', () => {
    const msg = 'EVT-REPL-00006: Sync-as-of time is more than 1051 hours ago.'
    const t = parseTables(['Id   Message', '--   -------', `m0   ${msg}`])
    expect(t[0]?.rows[0]?.[1]).toBe(msg)
  })
  it('finds two tables separated by a blank line', () => {
    const t = parseTables(['A   B', '-   -', '1   2', '', 'C   D', '-   -', '3   4'])
    expect(t).toHaveLength(2)
  })
  it('returns [] when there is no separator', () => {
    expect(parseTables(['hello world', 'foo   bar'])).toEqual([])
    expect(parseTables(['Title', '--------------------'])).toEqual([])
  })
  it('keeps a 1-cell header line that sits under a 2-cell line', () => {
    const t = parseTables([
      '            Pre-Comp   Total-Comp',
      '               (GiB)       Factor',
      '                       (Reduction %)',
      '--------   ---------   ----------',
      'a                 10        1.0x',
    ])
    expect(t[0]?.columns).toEqual(['', 'Pre-Comp (GiB)', 'Total-Comp Factor (Reduction %)'])
  })
  it('a 1-cell prose line directly above a 1-line header does not join the names', () => {
    const t = parseTables(['Some prose here', 'Name   Size', '----   ----', 'a      1'])
    expect(t[0]?.columns).toEqual(['Name', 'Size'])
  })
  it('parses the Filesys Compression block', () => {
    const t = parseTables([
      '                     Pre-Comp   Post-Comp   Global-Comp   Local-Comp      Total-Comp',
      '                        (GiB)       (GiB)        Factor       Factor          Factor',
      '                                                                       (Reduction %)',
      '----------------   ----------   ---------   -----------   ----------   -------------',
      'Currently Used:*   73565255.9    698443.8             -            -   105.3x (99.1)',
    ])
    expect(t[0]?.columns).toEqual([
      '',
      'Pre-Comp (GiB)',
      'Post-Comp (GiB)',
      'Global-Comp Factor',
      'Local-Comp Factor',
      'Total-Comp Factor (Reduction %)',
    ])
  })
})
