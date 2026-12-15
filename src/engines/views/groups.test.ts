import { describe, expect, it } from 'vitest'
import { GROUPS, groupOf, groupSystem } from './groups'
import { DETAIL_KEYS, FIFER_KEYS } from './keys'
import type { View, ViewKind } from './types'

const v = (id: string, kind: ViewKind): View => ({
  id,
  kind,
  title: id,
  tiles: [],
  charts: [],
  tables: [],
  facts: [],
  text: [],
  notes: [],
})

describe('groupSystem', () => {
  it('has a group for every detail and fifer key', () => {
    for (const k of [...DETAIL_KEYS, ...FIFER_KEYS]) expect(GROUPS).toContain(groupOf[k])
  })

  it('follows GROUPS order and drops empty groups', () => {
    const out = groupSystem(
      [v('s0-summary', 'summary'), v('s0-hardware', 'hardware'), v('s0-errors', 'errors')],
      0,
    )
    expect(out.map((g) => g.group)).toEqual(['overview', 'health', 'hardware'])
    expect(out[0]?.views.map((x) => x.id)).toEqual(['s0-summary'])
  })

  it('ignores annex, title, fleet and other systems', () => {
    const out = groupSystem(
      [
        v('s1-annex-1', 'annex'),
        v('fleet', 'fleet'),
        v('title', 'title'),
        v('s1-errors', 'errors'),
        v('s10-errors', 'errors'),
        v('s0-errors', 'errors'),
      ],
      1,
    )
    expect(out.flatMap((g) => g.views.map((x) => x.id))).toEqual(['s1-errors'])
  })

  it('keeps input order inside a group', () => {
    const out = groupSystem([v('s0-mtree', 'mtree'), v('s0-capacityNow', 'capacityNow')], 0)
    expect(out[0]?.views.map((x) => x.id)).toEqual(['s0-mtree', 's0-capacityNow'])
  })
})
