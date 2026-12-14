import { readFileSync } from 'node:fs'
import { buildDeck } from '@engines/export/pptx/build'
import { buildWorkbook } from '@engines/export/xlsx/build'
import { createIngest } from '@engines/ingest'
import { strToU8 } from 'fflate'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { stressInput } from './stress'

describe('stress input', () => {
  it('builds a deck and a workbook without throwing', async () => {
    const input = stressInput()
    const t = createT('en')
    expect((await buildDeck(input, t)).byteLength).toBeGreaterThan(0)
    expect(buildWorkbook(input, t).byteLength).toBeGreaterThan(0)
  }, 30_000)
})

describe('300-file ingest', () => {
  it('keeps one digest per day with bounded heap growth', () => {
    const rich = readFileSync(new URL('./fixtures/asup-rich.txt', import.meta.url), 'utf8')
    const at = (epoch: number) =>
      strToU8(rich.replace(/GENERATED_EPOCH_TIME=\d+/, `GENERATED_EPOCH_TIME=${epoch}`))
    const before = process.memoryUsage().heapUsed
    const ing = createIngest()
    // One file per day: dedup keeps a single digest per local day, so all 300 survive.
    for (let i = 0; i < 300; i += 20)
      ing.add(
        Array.from({ length: 20 }, (_, j) => {
          const e = 1796000000 + 43_200 + (i + j) * 86_400
          return { name: `r${e}.txt`, bytes: at(e) }
        }),
      )
    const r = ing.result()
    expect(r.systems).toHaveLength(1)
    expect(r.systems[0]?.digests).toHaveLength(300)
    expect(r.failedFiles).toHaveLength(0)
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(300 * 1024 * 1024)
  }, 30_000)
})
