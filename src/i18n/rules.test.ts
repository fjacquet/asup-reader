import { RULES, THRESHOLDS } from '@engines/findings/rules'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'

describe.each(['fr', 'en'] as const)('rules i18n (%s)', (lang) => {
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
    expect(t('rules.disk.temperature.condition')).toContain(String(THRESHOLDS.tempOrangeC))
  })
})
