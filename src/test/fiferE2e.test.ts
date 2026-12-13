// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { assembleDeckInput } from '@engines/assemble'
import { buildDeck } from '@engines/export/pptx/build'
import { ingestAsups } from '@engines/ingest'
import { buildViews } from '@engines/views/build'
import { cleanup, render } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { Dashboard } from '@/components/Dashboard'
import { createT } from '@/i18n'
import { useAsupStore } from '@/store/asupStore'
import type { Lang } from '@/types/deck'
import { slideXml } from './deck'
import { fiferBytes } from './fifer'

const now = new Date('2026-12-11T12:00:00')
const files = [{ name: 'f.xlsx', bytes: fiferBytes() }]
const deck = async (lang: Lang, extra: { name: string; bytes: Uint8Array }[] = []) => {
  const input = assembleDeckInput(
    ingestAsups([...extra, ...files]),
    { customer: '', lang, annex: true },
    now,
  )
  const t = createT(lang)
  const buf = await buildDeck(input, t)
  return { buf, xml: slideXml(buf), views: buildViews(input, t) }
}

describe('fifer end to end', () => {
  afterEach(() => {
    cleanup()
    useAsupStore.getState().reset()
  })

  it('fr deck: not-provided notice, CVE and concern, one slide per view', async () => {
    const { buf, xml, views } = await deck('fr')
    expect(buf.byteLength).toBeGreaterThan(0)
    const all = xml.join('')
    for (const s of ['Non fourni par cet export', 'CVE-2026-0001', 'No retention lock'])
      expect(all).toContain(s)
    // The attention legend shares a narrower column with its new ring and may be cut.
    expect(all).not.toMatch(/Tronqué : \d+ sur \d+ lignes, voir Excel, onglet (?!Attention)/)
    expect(xml.length).toBe(views.length)
  })

  it('en deck: not-provided notice', async () => {
    expect((await deck('en')).xml.join('')).toContain('Not provided by this export')
  })

  it('mixed ASUP and fifer deck builds with a fleet slide', async () => {
    const bytes = new Uint8Array(readFileSync(join(__dirname, 'fixtures/asup-rich.txt')))
    const { buf, views } = await deck('en', [{ name: 'asup-rich.txt', bytes }])
    expect(buf.byteLength).toBeGreaterThan(0)
    expect(views.some((v) => v.id.includes('fleet'))).toBe(true)
  })

  it('dashboard shows fifer, concerns and CVE sections and the not-provided notice', () => {
    useAsupStore.getState().reset()
    useAsupStore.getState().setLang('en')
    useAsupStore.getState().addFiles(files)
    const { container } = render(createElement(Dashboard))
    expect(container.querySelector('#s0-fifer')).not.toBeNull()
    expect(container.querySelector('#s0-concerns')).not.toBeNull()
    expect(container.querySelector('#s0-cve')).not.toBeNull()
    expect(container.querySelector('#s0-perf')?.textContent).toContain(
      'Not provided by this export',
    )
  })
})
