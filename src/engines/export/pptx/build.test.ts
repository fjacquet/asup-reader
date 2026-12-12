import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { DeckInput, Lang } from '@/types/deck'
import { minimalSystem, richSystem, slideRels, slideXml, testCtx } from '../../../test/deck'
import { buildDeck } from './build'
import { detailOffset } from './detail'
import { addAnnexSlides } from './slides/annex'

const input = (systems: DeckInput['systems'], annex: boolean, lang: Lang = 'en'): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'ACME',
  lang,
  annex,
  now: new Date('2026-12-11T12:00:00'),
})

async function annexCount(sys: DeckInput['systems'][number]): Promise<number> {
  const pptx = new PptxGenJS()
  addAnnexSlides(pptx, sys, testCtx(), 0)
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer).length
}

describe('buildDeck', () => {
  it('3 fleet + 14 per-system slides without annex', async () => {
    const buf = await buildDeck(input([richSystem()], false), createT('en'))
    expect(slideXml(buf)).toHaveLength(17)
    const two = await buildDeck(input([richSystem(), minimalSystem()], false), createT('en'))
    expect(slideXml(two)).toHaveLength(3 + 28)
  })
  it('summary tiles link into their own system block', async () => {
    const buf = await buildDeck(input([richSystem(), minimalSystem()], false), createT('en'))
    const rels = slideRels(buf)
    const tiles = [
      ['capacityNow', 'Capacity'],
      ['value', 'Compression'],
      ['attention', 'Alerts'],
      ['hardware', 'Hardware'],
      ['replication', 'Replication'],
      ['cyber', 'Security'],
    ] as const
    for (const n of [4, 3 + 14 + 1]) {
      const targets = [
        ...(rels[n - 1]?.matchAll(/Target="(?:\.\.\/slides\/)?slide(\d+)\.xml"/g) ?? []),
      ]
      const got = targets.map((m) => Number(m[1]))
      for (const [k] of tiles) expect(got).toContain(n + detailOffset(k))
    }
  })
  it('adds the annex slides when on', async () => {
    const sys = richSystem()
    const buf = await buildDeck(input([sys], true), createT('en'))
    expect(slideXml(buf)).toHaveLength(17 + (await annexCount(sys)))
  })
  it('handles rich + minimal with annex', async () => {
    const buf = await buildDeck(input([richSystem(), minimalSystem()], true), createT('en'))
    const all = slideXml(buf).join('')
    expect(all).toContain(richSystem().history.latest.identity.hostname)
    expect(all).toContain(minimalSystem().history.latest.identity.hostname)
  })
  it.each(['en', 'fr'] as const)('builds in %s', async (lang) => {
    const buf = await buildDeck(input([richSystem()], true, lang), createT(lang))
    expect(buf.byteLength).toBeGreaterThan(0)
  })
})
