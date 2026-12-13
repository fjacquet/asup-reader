import { describe, expect, it } from 'vitest'
import { LANGS } from '@/types/deck'
import { createT, resources } from './index'

function flatten(o: unknown, prefix = ''): string[] {
  if (typeof o !== 'object' || o === null) return [prefix]
  return Object.entries(o).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k))
}

describe('i18n', () => {
  const placeholders = (s: string) => (s.match(/\{\{\w+\}\}/g) ?? []).sort()
  const raw = (lang: keyof typeof resources, key: string) =>
    key
      .split('.')
      .reduce<unknown>(
        (o, k) => (o as Record<string, unknown>)[k],
        resources[lang].translation,
      ) as string
  for (const lang of LANGS.filter((l) => l !== 'fr')) {
    it(`${lang} matches fr: keys, placeholders, non-empty`, () => {
      const keys = flatten(resources.fr.translation).sort()
      expect(flatten(resources[lang].translation).sort()).toEqual(keys)
      for (const k of keys) {
        const v = raw(lang, k)
        expect(v, `${lang}:${k}`).not.toBe('')
        expect(placeholders(v), `${lang}:${k}`).toEqual(placeholders(raw('fr', k)))
      }
    })
  }
  it('interpolates', () => {
    const s = createT('fr')('common.truncated', { shown: 5, total: 40, sheet: 'S1 X' })
    expect(s).toContain('5')
    expect(s).toContain('40')
    expect(s).toContain('S1 X')
  })
  it('de translates a deck key', () => {
    expect(createT('de')('deck.badge.sheet', { sheet: 'S1 X' })).toContain('S1 X')
  })
  it('has deck keys', () => {
    expect(createT('fr')('deck.title.capacityNow', { pct: '78 %' })).toContain('78 %')
    expect(createT('en')('deck.badge.sheet', { sheet: 'S1 X' })).toContain('S1 X')
  })
})
