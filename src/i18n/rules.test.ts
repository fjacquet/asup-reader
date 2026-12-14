import { RULES, THRESHOLDS } from '@engines/findings/rules'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { LANGS } from '@/types/deck'

describe.each(LANGS)('rules i18n (%s)', (lang) => {
  const t = createT(lang)

  it.each(RULES.map((r) => r.id))('%s has a label and a condition', (id) => {
    for (const part of ['label', 'condition']) {
      const key = `rules.${id}.${part}`
      expect(t(key)).not.toBe(key)
    }
  })

  it.each(['security', 'configuration', 'operations'])('category %s is translated', (c) => {
    expect(t(`rules.category.${c}`)).not.toBe(`rules.category.${c}`)
  })

  it('pins thresholds to THRESHOLDS', () => {
    const used = t('rules.capacity.used.condition')
    expect(used).toContain(String(THRESHOLDS.usedPctOrange))
    expect(used).toContain(String(THRESHOLDS.usedPctRed))
    const cert = t('rules.security.certificate.condition')
    expect(cert).toContain(String(THRESHOLDS.certOrangeDays))
    expect(cert).toContain(String(THRESHOLDS.certRedDays))
    const temp = t('rules.disk.temperature.condition')
    expect(temp).toContain(String(THRESHOLDS.tempOrangeC))
    expect(temp).toContain(String(THRESHOLDS.tempRedC))
    const proj = t('rules.capacity.projection.condition')
    expect(proj).toContain(String(THRESHOLDS.projectionOrangeDays))
    expect(proj).toContain(String(THRESHOLDS.projectionRedDays))
    expect(t('rules.reduction.mtree.condition')).toContain(String(THRESHOLDS.minTotalFactor))
    const drops = t('rules.network.drops.condition')
    expect(drops).toContain(String(THRESHOLDS.dropsMax))
    // 0.01 % in en, 0,01 % in fr
    expect(drops.replace(',', '.')).toContain(String(THRESHOLDS.dropsRatio * 100))
    const lag = t('rules.replication.lag.condition')
    expect(lag).toContain(String(THRESHOLDS.replLagOrangeH))
    expect(lag).toContain(String(THRESHOLDS.replLagRedH))
    expect(t('rules.capacity.cleaningBehind.condition')).toContain(
      String(THRESHOLDS.cleaningBehindPct),
    )
    expect(t('rules.disk.sectorTrend.condition')).toContain(
      String(THRESHOLDS.sectorTrendWindowDays),
    )
    const mtu = t('rules.network.mtu.condition')
    for (const m of THRESHOLDS.mtuAllowed) expect(mtu).toContain(String(m))
    expect(t('rules.security.tls.condition').replace(',', '.')).toContain(
      String(THRESHOLDS.minTlsVersion),
    )
  })
})
