import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { fiferBytes } from '@/test/fifer'
import { analyzeSystem } from './analyze'
import { assembleDeckInput } from './assemble'
import { ingestAsups } from './ingest'

describe('assembleDeckInput', () => {
  it('analyzes each system and carries options through', () => {
    const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
    const r = ingestAsups([{ name: 'asup-rich.txt', bytes }])
    const now = new Date('2026-12-11T00:00:00Z')
    const d = assembleDeckInput(r, { customer: 'Acme', lang: 'en', annex: false }, now)
    expect(d.systems).toHaveLength(1)
    const history = d.systems[0]?.history
    if (!history) throw new Error('no system')
    expect(d.systems[0]?.analysis.findings).toEqual(analyzeSystem(history, now).findings)
    expect(d.customer).toBe('Acme')
    expect(d.annex).toBe(false)
    expect(d.now).toBe(now)
    expect(d.failedFiles).toEqual(r.failedFiles)
  })

  it('lists ASUP systems first, then fifer systems', () => {
    const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
    const r = ingestAsups([
      { name: 'x.xlsx', bytes: fiferBytes() },
      { name: 'asup-rich.txt', bytes },
    ])
    const d = assembleDeckInput(r, { customer: '', lang: 'en', annex: false }, new Date())
    expect(d.systems).toHaveLength(2)
    expect(d.systems[0]?.fifer).toBeUndefined()
    expect(d.systems[1]?.fifer).toBeDefined()
  })
})
