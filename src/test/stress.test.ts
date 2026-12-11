import { buildDeck } from '@engines/export/pptx/build'
import { buildWorkbook } from '@engines/export/xlsx/build'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { stressInput } from './stress'

describe('stress input', () => {
  it('builds a deck and a workbook without throwing', async () => {
    const input = stressInput()
    const t = createT('en')
    expect((await buildDeck(input, t)).byteLength).toBeGreaterThan(0)
    expect(buildWorkbook(input, t).byteLength).toBeGreaterThan(0)
  })
})
