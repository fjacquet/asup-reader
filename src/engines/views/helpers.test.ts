import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { Finding } from '@/types/facts'
import {
  countLevel,
  dropEmptyColumns,
  emptyView,
  levelOf,
  messageTitle,
  na,
  statusWord,
  subjectTone,
  uptimeDays,
  worstLevel,
  yn,
} from './helpers'

const t = createT('en')
const f = (level: Finding['level'], ruleId = 'r', subject = 's'): Finding => ({
  ruleId,
  category: 'security',
  focus: 'f',
  level,
  subject,
  value: 'v',
  source: 'x',
})

describe('worstLevel', () => {
  it('ranks findings', () => {
    expect(worstLevel([])).toBe('ok')
    expect(worstLevel([f('orange')])).toBe('orange')
    expect(worstLevel([f('orange'), f('red')])).toBe('red')
  })
})

describe('messageTitle', () => {
  it('clips to 90 chars with an ellipsis', () => {
    const s = messageTitle('h', 'x'.repeat(200))
    expect(s.length).toBeLessThanOrEqual(90)
    expect(s.endsWith('…')).toBe(true)
  })
})

describe('levelOf', () => {
  it('is unknown without data, else the worst matching level', () => {
    expect(levelOf([f('red', 'a.b')], /^a\./, false)).toBe('unknown')
    expect(levelOf([f('red', 'a.b'), f('orange', 'c')], /^a\./, true)).toBe('red')
    expect(levelOf([], /^a\./, true)).toBe('ok')
  })
})

describe('subjectTone', () => {
  it('is undefined without a matching finding, else its level', () => {
    expect(subjectTone([f('red', 'x', 'other')], ['x'], 'me')).toBeUndefined()
    expect(subjectTone([f('red', 'y', 'me')], ['x'], 'me')).toBeUndefined()
    expect(subjectTone([f('red', 'x', 'me')], ['x'], 'me')).toBe('red')
  })
})

describe('countLevel', () => {
  it('counts one level', () => {
    expect(countLevel([f('red'), f('orange'), f('red')], 'red')).toBe(2)
  })
})

describe('statusWord', () => {
  it('translates the level', () => {
    expect(statusWord(t, 'ok')).toBe(t('deck.status.ok'))
  })
})

describe('uptimeDays', () => {
  it('extracts days, else n/a', () => {
    expect(uptimeDays(t, '10:22 up 308 days, 4:01')).toBe(t('fleet.uptimeDays', { count: 308 }))
    expect(uptimeDays(t, 'garbage')).toBe(t('common.notAvailable'))
    expect(uptimeDays(t, undefined)).toBe(t('common.notAvailable'))
  })
})

describe('na / yn', () => {
  it('map unknown to n/a', () => {
    expect(na(t, undefined)).toBe(t('common.notAvailable'))
    expect(na(t, '')).toBe(t('common.notAvailable'))
    expect(na(t, 0)).toBe('0')
    expect(yn(t, undefined)).toBe(t('common.notAvailable'))
    expect(yn(t, true)).toBe(t('common.yes'))
    expect(yn(t, false)).toBe(t('common.no'))
  })
})

describe('dropEmptyColumns', () => {
  const table = {
    headers: ['a', 'b', 'c'],
    rows: [
      ['1', 'n/a', 'x'],
      ['2', '', 'y'],
    ],
    tones: [],
  }
  it('drops all-empty columns and keeps header alignment', () => {
    const out = dropEmptyColumns(table, 'n/a')
    expect(out.headers).toEqual(['a', 'c'])
    expect(out.rows).toEqual([
      ['1', 'x'],
      ['2', 'y'],
    ])
  })
  it('keeps every column when there are no rows', () => {
    expect(dropEmptyColumns({ headers: ['a'], rows: [] }, 'n/a').headers).toEqual(['a'])
  })
})

describe('emptyView', () => {
  it('has every collection empty', () => {
    expect(emptyView('s0-x', 'summary', 'T')).toEqual({
      id: 's0-x',
      kind: 'summary',
      title: 'T',
      tiles: [],
      charts: [],
      tables: [],
      facts: [],
      text: [],
      notes: [],
    })
  })
})
