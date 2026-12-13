import { describe, expect, it } from 'vitest'
import { resources } from './index'

function flatten(o: unknown, prefix = ''): [string, string][] {
  if (typeof o === 'string') return [[prefix, o]]
  if (typeof o !== 'object' || o === null) return []
  return Object.entries(o).flatMap(([k, v]) => flatten(v, prefix ? `${prefix}.${k}` : k))
}

const BUDGETED = /^(deck\.title\.|common\.|deck\.badge\.)/
const fr = new Map(flatten(resources.fr.translation))

// Titles and tiles are fixed-size boxes: de/it may be at most 1.6x the fr length (+4).
describe.each(['de', 'it'] as const)('long-text budget (%s)', (lang) => {
  it('keeps titles, common labels and badges within the slide budget', () => {
    const offenders = flatten(resources[lang].translation)
      .filter(([k]) => BUDGETED.test(k))
      .map(([k, v]) => ({ k, len: v.length, max: Math.ceil(1.6 * (fr.get(k)?.length ?? 0)) + 4 }))
      .filter((o) => o.len > o.max)
    expect(offenders).toEqual([])
  })
})
