import { ANNEX, planAnnex } from '@engines/export/annex'
import { splitSubsections } from '@engines/parser/splitSections'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import type { SystemDeckData } from '@/types/deck'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../../test/deck'
import { addAnnexSlides } from './annex'

async function render(sys: SystemDeckData): Promise<string[]> {
  const pptx = new PptxGenJS()
  addAnnexSlides(pptx, sys, testCtx(), 0)
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
}

function withLongSection(sys: SystemDeckData): SystemDeckData {
  const latest = {
    ...sys.history.latest,
    sections: [
      ...sys.history.latest.sections,
      {
        name: 'BIG SECTION',
        startLine: 0,
        subsections: [],
        lines: Array.from({ length: 50 }, (_, i) => `big-line-${i + 1}`),
      },
    ],
    warnings: [{ section: 'BIG SECTION', message: 'odd thing' }],
  }
  return { ...sys, history: { ...sys.history, latest } }
}

describe('addAnnexSlides', () => {
  it('one slide per section plus a warnings slide, last, with hostname', async () => {
    const sys = withLongSection(richSystem())
    const plan = planAnnex(sys.history.latest, 0)
    const xml = await render(sys)
    expect(xml).toHaveLength(plan.length + 1)
    expect(xml[0]).toContain(sys.history.latest.identity.hostname)
    const last = xml[xml.length - 1] ?? ''
    expect(last).toContain(testCtx().t('annex.warningsTitle'))
    expect(last).toContain('BIG SECTION: odd thing')
  })
  it('names the Excel tab on a non-fitting section and truncates', async () => {
    const sys = withLongSection(richSystem())
    const plan = planAnnex(sys.history.latest, 0)
    const i = plan.findIndex((e) => e.section === 'BIG SECTION')
    const xml = await render(sys)
    expect(plan[i]?.sheet).toBeDefined()
    expect(xml[i]).toContain(plan[i]?.sheet)
    expect(xml[i]).toContain('>big-line-5<')
    expect(xml[i]).not.toContain('>big-line-6<')
    expect(xml[i]).toContain('5 of 50 lines shown')
    expect(xml[i]).not.toContain('characters')
  })
  it('shows noWarnings on a single warnings slide when there are none', async () => {
    const sys = minimalSystem()
    const latest = { ...sys.history.latest, warnings: [] }
    const xml = await render({ ...sys, history: { ...sys.history, latest } })
    const title = testCtx().t('annex.warningsTitle')
    const warn = xml.filter((x) => x.includes(title))
    expect(warn).toHaveLength(1)
    expect(warn[0]).toContain(testCtx().t('annex.noWarnings'))
  })
  it('paginates 30 warnings over 3 slides, none dropped', async () => {
    const sys = richSystem()
    const warnings = Array.from({ length: 30 }, (_, i) => ({ message: `warn-${i + 1}` }))
    const latest = { ...sys.history.latest, warnings }
    const xml = await render({ ...sys, history: { ...sys.history, latest } })
    const warn = xml.filter((x) => x.includes(testCtx().t('annex.warningsTitle')))
    expect(warn).toHaveLength(3)
    for (let i = 1; i <= 30; i++) expect(warn.join('')).toContain(`>warn-${i}<`)
  })
  it('uses the line-based cut note for a section cut only by long lines', async () => {
    const sys = richSystem()
    const long = 'x'.repeat(ANNEX.maxCols + 40)
    const latest = {
      ...sys.history.latest,
      sections: [{ name: 'WIDE', startLine: 0, subsections: [], lines: ['a', long, 'b'] }],
    }
    const s = { ...sys, history: { ...sys.history, latest } }
    const xml = await render(s)
    const sheet = planAnnex(latest, 0)[0]?.sheet ?? ''
    expect(xml[0]).toContain(`3 of 3 lines shown, lines cut at ${ANNEX.maxCols} characters`)
    expect(xml[0]).toContain(sheet)
    expect(xml[0]).not.toContain('x'.repeat(ANNEX.maxCols + 1))
  })
  it('never uses a monospace font', async () => {
    const xml = await render(withLongSection(richSystem()))
    expect(xml.join('')).not.toMatch(/courier/i)
  })

  const withSection = (name: string, lines: string[]): SystemDeckData => {
    const sys = richSystem()
    const latest = {
      ...sys.history.latest,
      sections: [{ name, startLine: 0, lines, subsections: splitSubsections(lines) }],
    }
    return { ...sys, history: { ...sys.history, latest } }
  }

  it('renders a parsed table as a real table plus its free lines', async () => {
    const xml = await render(
      withSection('TBL', [
        'Mini Show',
        '---------',
        'Mode: fast',
        'Name   Size',
        '----   ----',
        'alpha  11',
        'beta   22',
        '',
        'Total: 5',
      ]),
    )
    expect(xml[0]).toContain('<a:tbl>')
    for (const v of ['Name', 'Size', 'alpha', '22', 'Mini Show', 'Mode: fast', 'Total: 5'])
      expect(xml[0]).toContain(`>${v}<`)
    expect((xml[0] ?? '').split('>alpha<')).toHaveLength(2)
  })

  it('escapes special characters in a table cell', async () => {
    const xml = await render(
      withSection('ESC', ['Name   Val', '----   ---', 'a&b    x<y', 'q"r    z']),
    )
    expect(xml[0]).toContain('a&amp;b')
    expect(xml[0]).toContain('x&lt;y')
  })

  it('previews a non-fitting table section with a sheet badge', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => `row${String(i + 1).padStart(2, '0')}  v`)
    const sys = withSection('LONGTBL', ['Name   Val', '----   ---', ...rows])
    const xml = await render(sys)
    const sheet = planAnnex(sys.history.latest, 0)[0]?.sheet ?? ''
    expect(sheet).not.toBe('')
    expect(xml[0]).toContain('<a:tbl>')
    expect(xml[0]).toContain('>row01<')
    expect(xml[0]).toContain(`>row0${ANNEX.previewLines}<`)
    expect(xml[0]).not.toContain(`>row0${ANNEX.previewLines + 1}<`)
    expect(xml[0]).toContain(testCtx().t('deck.badge.sheet', { sheet }))
  })

  it('renders a 25-row table section completely or points to an Excel tab', async () => {
    const rows = Array.from({ length: 25 }, (_, i) => `r${String(i + 1).padStart(2, '0')}  v`)
    const sys = withSection('MID', ['Name   Val', '----   ---', ...rows])
    const e = planAnnex(sys.history.latest, 0)[0]
    const x = (await render(sys))[0] ?? ''
    if (e?.fits) expect(x).toContain('>r25<')
    else {
      expect(e?.sheet).toBeDefined()
      expect(x).toContain(testCtx().t('deck.badge.sheet', { sheet: e?.sheet ?? '' }))
    }
    expect(x).not.toContain('Excel tab ""')
  })

  it('shows exactly one cut note on a non-fitting table section', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => `row${String(i + 1).padStart(2, '0')}  v`)
    const x = (await render(withSection('LONGTBL', ['Name   Val', '----   ---', ...rows])))[0] ?? ''
    expect(x.split('lines shown')).toHaveLength(2)
    expect(x).toContain('5 of 40 lines shown')
  })

  it('a fitting section with an over-long cell keeps all rows, gets the sheet badge', async () => {
    const lines = ['Id   Name', '--   ----', `1    ${'x'.repeat(100)}`, '2    short']
    const sys = richSystem()
    const latest = {
      ...sys.history.latest,
      sections: [{ name: 'LONGCELL', startLine: 0, lines, subsections: splitSubsections(lines) }],
    }
    const custom = { ...sys, history: { ...sys.history, latest } }
    const [e] = planAnnex(latest, 0)
    expect(e?.fits).toBe(true)
    const xml = (await render(custom))[0] ?? ''
    expect(xml).toContain('short')
    expect(xml).toContain(testCtx().t('deck.badge.sheet', { sheet: e?.sheet ?? '' }))
  })
})
