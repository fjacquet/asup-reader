import { describe, expect, it } from 'vitest'
import { createT, resources } from '@/i18n'
import type { DeckInput, Lang } from '@/types/deck'
import { minimalSystem, richSystem } from '../../test/deck'
import { fiferSystem } from '../../test/fifer'
import { buildViews, slideOf } from './build'
import type { View } from './types'

const input = (over: Partial<DeckInput> = {}, lang: Lang = 'en'): DeckInput => ({
  systems: [richSystem()],
  failedFiles: [],
  customer: 'ACME',
  lang,
  annex: false,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
  ...over,
})
const views = (over: Partial<DeckInput> = {}, lang: Lang = 'en') =>
  buildViews(input(over, lang), createT(lang))
const ids = (vs: View[]) => vs.map((v) => v.id)

const flat = (o: unknown, p = ''): string[] =>
  typeof o === 'string'
    ? [p]
    : Object.entries(o as object).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k))

describe('every lights chart carries a colour key', () => {
  it('lists each used tone', () => {
    const t = createT('en')
    const views = buildViews(
      {
        systems: [richSystem(), minimalSystem()],
        failedFiles: [],
        customer: 'X',
        lang: 'en',
        annex: false,
        units: 'binary',
        now: new Date('2026-12-11T12:00:00'),
      },
      t,
    )
    const charts = views.flatMap((v) => v.charts).filter((c) => c.kind === 'lights')
    expect(charts.length).toBeGreaterThan(2)
    for (const c of charts) {
      const used = new Set(c.rows.flatMap((r) => r.cells.map((x) => x.tone)))
      for (const tone of ['ok', 'orange', 'red', 'unknown'] as const)
        if (used.has(tone)) expect(c.legend?.some((l) => l.tone === tone)).toBe(true)
    }
  })
})

describe('buildViews', () => {
  it('one system: title + 22 views, no fleet', () => {
    const vs = views()
    expect(vs).toHaveLength(23)
    expect(vs[0]?.id).toBe('title')
    expect(vs.some((v) => v.kind === 'fleet' || v.kind === 'fleetAttention')).toBe(false)
    expect(vs[1]?.id).toBe('s0-summary')
  })
  it('two systems: fleet views and 2 x 22 system views', () => {
    const vs = views({ systems: [richSystem(), minimalSystem()] })
    expect(ids(vs).slice(0, 3)).toEqual(['title', 'fleet', 'fleetAttention'])
    expect(vs).toHaveLength(3 + 44)
    expect(vs.filter((v) => v.id.startsWith('s1-'))).toHaveLength(22)
  })
  it('fifer system gets fifer, concerns and cve after identity, ASUP systems do not', () => {
    const vs = views({ systems: [fiferSystem(), richSystem()] })
    const kinds = (p: string) => vs.filter((v) => v.id.startsWith(p)).map((v) => v.kind)
    expect(kinds('s0-').slice(1, 5)).toEqual(['identity', 'fifer', 'concerns', 'cve'])
    expect(kinds('s1-')).not.toContain('fifer')
    expect(new Set(ids(vs)).size).toBe(vs.length)
  })
  it('ids are unique', () => {
    const vs = views({ systems: [richSystem(), minimalSystem()] })
    expect(new Set(ids(vs)).size).toBe(vs.length)
  })
  it('failed files show on the title view with one system', () => {
    const vs = views({ failedFiles: [{ file: 'x.txt', reason: 'not-asup' }] })
    expect(JSON.stringify(vs[0]?.tables)).toContain('x.txt')
  })
  it('every tile link is a view id; system 2 links stay in system 2', () => {
    const vs = views({ systems: [richSystem(), minimalSystem()] })
    const all = new Set(ids(vs))
    const links = vs.flatMap((v) => {
      const lit = v.charts.flatMap((c) =>
        c.kind === 'lights' ? c.rows.flatMap((r) => r.cells) : [],
      )
      return [...v.tiles, ...lit].flatMap((x) => (x.link ? [[v.id, x.link]] : []))
    })
    expect(links.length).toBeGreaterThan(0)
    for (const [from, to] of links) {
      expect(all.has(to as string)).toBe(true)
      if (from?.startsWith('s1-')) expect(to).toMatch(/^s1-/)
    }
  })
  it('drops all-n/a columns', () => {
    const na = createT('en')('common.notAvailable')
    const mtree = views().find((v) => v.id === 's0-mtree')
    expect(mtree?.tables.length).toBeGreaterThan(0)
    for (const tb of mtree?.tables ?? [])
      for (const j of tb.headers.keys())
        expect(tb.rows.length === 0 || tb.rows.some((r) => r[j] !== na)).toBe(true)
  })
  it('fr and en give the same ids, and no view string is a raw i18n key', () => {
    const o = {
      systems: [richSystem(), minimalSystem()],
      failedFiles: [{ file: 'x', reason: 'unreadable' as const }],
    }
    expect(ids(views(o, 'fr'))).toEqual(ids(views(o, 'en')))
    const keys = new Set(flat(resources.en.translation))
    const strings = (o: unknown): string[] =>
      typeof o === 'string'
        ? [o]
        : o && typeof o === 'object'
          ? Object.values(o).flatMap(strings)
          : []
    for (const s of views(o, 'en').flatMap(strings)) expect(keys.has(s)).toBe(false)
  })
})

describe('slideOf', () => {
  it('is 1-based and undefined for unknown ids', () => {
    const vs = views()
    expect(slideOf(vs)('title')).toBe(1)
    expect(slideOf(vs)('s0-summary')).toBe(2)
    expect(slideOf(vs)('nope')).toBeUndefined()
  })
})
