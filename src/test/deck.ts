import { readFileSync } from 'node:fs'
import { analyzeSystem } from '@engines/analyze'
import { makeFmt } from '@engines/export/format'
import { ingestAsups } from '@engines/ingest'
import { strFromU8, unzipSync } from 'fflate'
import { createT } from '@/i18n'
import type { Lang, SlideCtx, SystemDeckData, Units } from '@/types/deck'

const DEFAULT_NOW = new Date('2026-12-11T12:00:00')

function fromFixture(name: string, now: Date): SystemDeckData {
  const bytes = readFileSync(new URL(`./fixtures/${name}`, import.meta.url))
  const { systems } = ingestAsups([{ name, bytes: new Uint8Array(bytes) }])
  const history = systems[0]
  if (!history) throw new Error(`fixture ${name} yielded no system`)
  return { history, analysis: analyzeSystem(history, now) }
}

export const richSystem = (now: Date = DEFAULT_NOW) => fromFixture('asup-rich.txt', now)
export const resilienceSystem = (now: Date = DEFAULT_NOW) => fromFixture('asup-resilience.txt', now)
export const minimalSystem = (now: Date = DEFAULT_NOW) => fromFixture('asup-minimal.txt', now)

/** Slide XML strings of a PPTX, ordered by slide number. */
export function slideXml(buf: ArrayBuffer): string[] {
  const files = unzipSync(new Uint8Array(buf))
  return Object.keys(files)
    .map((k) => ({ k, n: /^ppt\/slides\/slide(\d+)\.xml$/.exec(k)?.[1] }))
    .filter((e): e is { k: string; n: string } => e.n !== undefined)
    .sort((a, b) => Number(a.n) - Number(b.n))
    .map((e) => strFromU8(files[e.k] ?? new Uint8Array()))
}

/** Slide rels XML of a PPTX, ordered by slide number. */
export function slideRels(buf: ArrayBuffer): string[] {
  const files = unzipSync(new Uint8Array(buf))
  return Object.keys(files)
    .map((k) => ({ k, n: /^ppt\/slides\/_rels\/slide(\d+)\.xml\.rels$/.exec(k)?.[1] }))
    .filter((e): e is { k: string; n: string } => e.n !== undefined)
    .sort((a, b) => Number(a.n) - Number(b.n))
    .map((e) => strFromU8(files[e.k] ?? new Uint8Array()))
}

export function testCtx(lang: Lang = 'en', units: Units = 'binary'): SlideCtx {
  const t = createT(lang)
  return { t, fmt: makeFmt(lang, t, units), lang, now: DEFAULT_NOW }
}
