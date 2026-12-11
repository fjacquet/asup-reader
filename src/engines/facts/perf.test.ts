import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractPerf } from './perf'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))

describe('extractPerf', () => {
  const perf = extractPerf(load('asup-rich.txt'))
  it('parses 9 samples', () => {
    expect(perf).toHaveLength(9)
    expect(perf[0]).toEqual({
      time: '2026-12-10T06:45:00',
      readMBs: 0,
      writeMBs: 0,
      replNetInMBs: 0.44,
      replNetOutMBs: 0.01,
      replPreInMBs: 2.76,
      replPreOutMBs: 0,
      opsPerSec: 11,
    })
  })
  it('handles overflowing cells', () => {
    const s = perf.find((p) => p.time.endsWith('07:15:00'))
    expect(s?.replPreInMBs).toBe(20447.05)
    expect(s?.opsPerSec).toBe(139)
  })
  it('returns [] when absent', () => {
    expect(extractPerf(load('asup-minimal.txt'))).toEqual([])
  })
})
