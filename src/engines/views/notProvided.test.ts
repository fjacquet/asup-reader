import { analyzeFifer } from '@engines/analyzeFifer'
import { parseFifer } from '@engines/parser/fifer'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { DeckInput } from '@/types/deck'
import { richSystem, testCtx } from '../../test/deck'
import { fiferBytes, fiferSystem } from '../../test/fifer'
import { buildViews } from './build'
import { applyNotProvided } from './notProvided'
import { summaryView } from './summary'
import type { View } from './types'

const t = createT('fr')
const cellsOf = (v: View) => {
  const c = v.charts[0]
  return c?.kind === 'lights' ? (c.rows[0]?.cells ?? []) : []
}
const input = (sys: DeckInput['systems'][number]): DeckInput => ({
  systems: [sys],
  failedFiles: [],
  customer: 'ACME',
  lang: 'fr',
  annex: false,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
})
const fifer = buildViews(input(fiferSystem()), t)
const of = (kind: string) => fifer.find((v) => v.kind === kind)

describe('applyNotProvided', () => {
  it.each(['perf', 'diskPerf', 'errors'])('%s is one unknown tile', (k) => {
    const v = of(k)
    expect(v?.tiles).toHaveLength(1)
    expect(v?.tiles[0]).toMatchObject({ tone: 'unknown', value: 'Non fourni par cet export' })
    expect(v?.tables).toEqual([])
    expect(v?.charts).toEqual([])
  })
  it('hardware keeps ports, drops enclosures', () => {
    const v = of('hardware')
    expect(v?.tiles[0]?.tone).toBe('unknown')
    expect(v?.tables.some((x) => x.sheet === 'Enclosures')).toBe(false)
    expect(v?.tables.some((x) => x.sheet === 'Ports')).toBe(true)
  })
  it('never claims ok on disk/perf/alert views', () => {
    for (const k of ['perf', 'diskPerf', 'errors', 'hardware'])
      expect(of(k)?.tiles.some((x) => x.tone === 'ok')).toBe(false)
  })
  it('summary Alerts tile is unknown and not provided, with or without concerns', () => {
    const noConcerns = analyzeFifer(
      parseFifer(
        'e.xlsx',
        fiferBytes({
          Concerns: [['Category', 'Focus Area', 'Severity', 'Deduction', 'Concern', 'Details']],
        }),
      ),
      new Date('2026-12-11T12:00:00'),
    )
    for (const sys of [fiferSystem(), noConcerns]) {
      const tile = cellsOf(summaryView(sys, testCtx('fr'), 0))[2]
      expect(tile).toMatchObject({
        link: 's0-attention',
        tone: 'unknown',
        value: 'Non fourni par cet export',
      })
    }
  })
  it('summary Alerts tile is unchanged for ASUP', () => {
    const tile = cellsOf(summaryView(richSystem(), testCtx('fr'), 0))[2]
    expect(tile?.link).toBe('s0-attention')
    expect(tile?.value).not.toBe('Non fourni par cet export')
  })
  it('is identity for an ASUP system', () => {
    const sys = richSystem()
    for (const v of buildViews(input(sys), t)) expect(applyNotProvided(v, sys, t)).toBe(v)
  })
})
