import { strFromU8, unzipSync } from 'fflate'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, slideXml, testCtx } from '@/test/deck'
import type { SystemDeckData } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { LEVEL_COLOR } from '../theme'
import {
  addAttentionSlide,
  addErrorsSlide,
  addHardwareSlide,
  addReplicationSlide,
  addSecuritySlide,
} from './health'

const adders = [
  addReplicationSlide,
  addErrorsSlide,
  addHardwareSlide,
  addSecuritySlide,
  addAttentionSlide,
]
const build = async (sys: SystemDeckData) => {
  const pptx = new PptxGenJS()
  for (const a of adders) a(pptx, sys, testCtx())
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
}

describe('health slides', () => {
  it('builds 5 slides with hostname; attention lists every finding value or truncates', async () => {
    const sys = richSystem()
    const xml = await build(sys)
    expect(xml).toHaveLength(5)
    const host = sys.history.latest.identity.hostname
    for (const x of xml) expect(x).toContain(host)
    const att = xml[4] ?? ''
    const findings = sys.analysis.findings
    expect(findings.length).toBeGreaterThan(0)
    if (findings.length > 6) expect(att).toContain('Attention')
    else
      for (const f of findings) expect(att).toContain(f.value.slice(0, 59).replace(/&/g, '&amp;'))
    for (const f of findings.filter((x) => x.ruleId === 'security.certificate'))
      expect(xml[3]).toContain(f.subject)
  })

  it('titles are message titles built from the facts', async () => {
    const sys = richSystem()
    const f = sys.analysis.facts
    const host = sys.history.latest.identity.hostname
    const xml = await build(sys)
    const ok = f.replication.filter(
      (c) =>
        !sys.analysis.findings.some(
          (x) =>
            x.ruleId === 'replication.state' && x.subject === (c.destination ?? `ctx ${c.ctx}`),
        ),
    ).length
    expect(xml[0]).toContain(`${host} — ${ok} / ${f.replication.length} contexts healthy`)
    expect(xml[1]).toContain(`${host} — ${f.alerts.length} error(s)`)
    const d = f.diskStates
    expect(xml[2]).toContain(
      d?.failed === undefined || d.total === undefined
        ? `${host} — Hardware`
        : `${host} — ${d.failed} failed disk(s) / ${d.total}`,
    )
    const sec = sys.analysis.findings.filter(
      (x) => x.ruleId.startsWith('security.') || x.ruleId === 'time.ntp',
    ).length
    expect(xml[3]).toContain(`${host} — ${sec} item(s) to address`)
    const n = (l: string) => sys.analysis.findings.filter((x) => x.level === l).length
    expect(xml[4]).toContain(`${host} — ${n('red')} red, ${n('orange')} orange`)
    expect(xml[4]).toContain('Legend')
  })

  it('hardware draws a disk-state doughnut', async () => {
    const sys = richSystem()
    const d = sys.analysis.facts.diskStates
    const pptx = new PptxGenJS()
    addHardwareSlide(pptx, sys, testCtx())
    const files = unzipSync(
      new Uint8Array((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer),
    )
    const name = Object.keys(files).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k)) ?? ''
    const chart = strFromU8(files[name] ?? new Uint8Array())
    expect(chart).toContain('doughnutChart')
    for (const v of [d?.inUse, d?.spare, d?.failed].filter((x) => x !== undefined))
      expect(chart).toContain(`<c:v>${v}</c:v>`)
    expect(chart).toContain('In use')
  })

  it('minimal system: unknown values fall back to the topic title, no undefined/NaN', async () => {
    const m = minimalSystem()
    const host = m.history.latest.identity.hostname
    const xml = await build(m)
    expect(xml[0]).toContain(`${host} — Replication`)
    expect(xml[2]).toContain(`${host} — Hardware`)
    for (const x of xml) expect(x).not.toMatch(/undefined|NaN/)
  })

  it('colours an alert only when a finding flags it (INFO stays plain)', async () => {
    const sys = richSystem()
    const alert = (id: string, severity: string) => ({
      id,
      severity,
      postTime: '',
      class: 'c',
      object: 'o',
      message: 'm',
    })
    const finding = { ruleId: 'alerts.active', level: 'orange', subject: 'W1', value: 'm' }
    const custom = {
      ...sys,
      analysis: {
        ...sys.analysis,
        facts: { ...sys.analysis.facts, alerts: [alert('I1', 'INFO'), alert('W1', 'WARNING')] },
        findings: [{ ...sys.analysis.findings[0], ...finding } as Finding],
      },
    }
    const xml = (await build(custom))[1] ?? ''
    expect(xml.split(LEVEL_COLOR.orange)).toHaveLength(2)
    expect(xml).not.toContain(LEVEL_COLOR.red)
  })

  it('colours a flagged port with its finding level, not a fixed orange', async () => {
    const sys = richSystem()
    const ports = [{ name: 'eth0', speed: '10G', linkUp: false, mtu: 1500 }]
    const finding = { ruleId: 'network.linkDown', level: 'red', subject: 'eth0', value: 'down' }
    const custom = {
      ...sys,
      analysis: {
        ...sys.analysis,
        facts: { ...sys.analysis.facts, ports },
        findings: [{ ...sys.analysis.findings[0], ...finding } as Finding],
      },
    }
    const xml = (await build(custom))[2] ?? ''
    expect(xml).toContain(LEVEL_COLOR.red)
    expect(xml).not.toContain(LEVEL_COLOR.orange)
  })

  it('colours a subject by its worst finding, whatever the order', async () => {
    const sys = richSystem()
    const certificates = [{ kind: 'host', subject: 'cn=x', validUntil: '2027-01-01' }]
    const base = sys.analysis.findings[0] as Finding
    const f = (level: string) =>
      ({ ...base, ruleId: 'security.certificate', level, subject: 'cn=x', value: 'v' }) as Finding
    const custom = {
      ...sys,
      analysis: {
        ...sys.analysis,
        facts: { ...sys.analysis.facts, certificates },
        findings: [f('orange'), f('red')],
      },
    }
    const xml = (await build(custom))[3] ?? ''
    expect(xml).toContain(LEVEL_COLOR.red)
  })

  it('caps alerts at 6 and attention at 6 rows', async () => {
    const sys = richSystem()
    const alerts = Array.from({ length: 15 }, (_, i) => ({
      id: `A${i}`,
      severity: 'WARNING',
      postTime: '',
      class: 'c',
      object: 'o',
      message: 'm',
    }))
    const finding = sys.analysis.findings[0] as Finding
    const findings = Array.from({ length: 15 }, (_, i) => ({ ...finding, subject: `S${i}` }))
    const custom = {
      ...sys,
      analysis: { ...sys.analysis, facts: { ...sys.analysis.facts, alerts }, findings },
    }
    const xml = await build(custom)
    expect(xml[1]).toContain('Truncated: 6 of 15')
    expect(xml[4]).toContain('Truncated: 6 of 15')
  })

  it('does not throw on the minimal system', async () => {
    expect(await build(minimalSystem())).toHaveLength(5)
  })

  it('hardware with unknown failed count: topic title, no chart, no "0 failed"', async () => {
    const sys = richSystem()
    const facts = { ...sys.analysis.facts, diskStates: { total: 10 } }
    const pptx = new PptxGenJS()
    addHardwareSlide(pptx, { ...sys, analysis: { ...sys.analysis, facts } }, testCtx())
    const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
    const host = sys.history.latest.identity.hostname
    expect(slideXml(buf)[0]).toContain(`${host} — Hardware`)
    expect(slideXml(buf)[0]).not.toContain('failed disk')
    expect(
      Object.keys(unzipSync(new Uint8Array(buf))).some((k) => k.includes('charts/chart')),
    ).toBe(false)
  })

  it('hardware doughnut keeps only the known slices', async () => {
    const sys = richSystem()
    const facts = { ...sys.analysis.facts, diskStates: { total: 10, inUse: 9, failed: 1 } }
    const pptx = new PptxGenJS()
    addHardwareSlide(pptx, { ...sys, analysis: { ...sys.analysis, facts } }, testCtx())
    const files = unzipSync(
      new Uint8Array((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer),
    )
    const name = Object.keys(files).find((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k)) ?? ''
    const chart = strFromU8(files[name] ?? new Uint8Array())
    expect(chart).toContain('In use')
    expect(chart).toContain('Failed')
    expect(chart).not.toContain('Spare')
  })
})
