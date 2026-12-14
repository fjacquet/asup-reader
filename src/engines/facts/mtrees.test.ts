import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractMtrees } from './mtrees'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))

describe('lockMode wording', () => {
  const mode = (word: string) => {
    const snap = load('asup-resilience.txt')
    const sub = snap.sections
      .flatMap((s) => s.subsections)
      .find((s) => s.title.startsWith('Mtree Retention-lock'))
    if (sub)
      sub.lines = [
        'Mtree: /data/col1/mtree-a',
        'Retention-lock                              enabled',
        `Retention-lock mode                         ${word}`,
      ]
    return extractMtrees(snap).find((x) => x.path === '/data/col1/mtree-a')?.lockMode
  }
  it.each([
    ['Compliance', 'compliance'],
    ['governance', 'governance'],
    ['N/A', 'none'],
    ['disabled', 'none'],
    ['none', 'none'],
    ['enterprise', undefined],
  ])('%s -> %s', (word, want) => {
    expect(mode(word)).toBe(want)
  })
})

describe('extractMtrees', () => {
  const m = extractMtrees(load('asup-rich.txt'))
  it('lists 6 mtrees with the first one empty', () => {
    expect(m).toHaveLength(6)
    expect(m[0]).toMatchObject({
      path: '/data/col1/backup',
      preCompGiB: 0,
      status: 'RW',
      retentionLock: 'disabled (never enabled)',
      retentionLockEnabled: false,
      snapshots: { total: 0, notExpired: 0, expired: 0 },
    })
    expect(m[0]?.comp24h).toBeUndefined()
  })
  it('joins compression and snapshots', () => {
    const o = m.find((x) => x.path === '/data/col1/oracle-dev-val-x0000-b')
    expect(o).toMatchObject({ preCompGiB: 78874.3, status: 'RO/RD' })
    expect(o?.comp24h?.totalFactor).toBe(1.6)
    expect(o?.comp7d).toEqual({
      preCompGiB: 178110.8,
      postCompGiB: 2797.1,
      globalFactor: 55.3,
      localFactor: 1.2,
      totalFactor: 63.7,
    })
    expect(o?.snapshots).toEqual({ total: 4, notExpired: 1, expired: 3 })
    expect(o?.retentionLockEnabled).toBeUndefined()
  })
  it('returns [] on minimal fixture', () => {
    expect(extractMtrees(load('asup-minimal.txt'))).toEqual([])
  })
})
