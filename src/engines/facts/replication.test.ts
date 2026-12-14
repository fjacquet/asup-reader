import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractReplicationDetail, latestRow } from './replication'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))

describe('extractReplicationDetail', () => {
  const d = extractReplicationDetail(load('asup-resilience.txt'))
  it('computes lag in hours and carries date/time to continuation rows', () => {
    expect(d?.rows).toHaveLength(4)
    expect(d?.rows[0]).toEqual({
      ctx: 1,
      date: '2026-12-13',
      time: expect.any(String),
      preCompKB: 1200000,
      networkKB: 400000,
      syncAsOf: 'Sun Dec 13 06:56',
      lagHours: 0.07,
    })
    expect(d?.rows[1]).toMatchObject({
      ctx: 2,
      date: '2026-12-13',
      preCompKB: 300000,
      networkKB: 55000,
      lagHours: 2,
    })
    expect(d?.rows[2]?.lagHours).toBe(0.5)
  })
  it('leaves lag undefined without a parsable sync-as-of', () => {
    expect(d?.rows[3]?.syncAsOf).toBeUndefined()
    expect(d?.rows[3]?.lagHours).toBeUndefined()
  })
  it('uses the previous year when sync-as-of would land after the row', () => {
    const snap = load('asup-resilience.txt')
    const sub = snap.sections
      .flatMap((s) => s.subsections)
      .find((s) => s.title.startsWith('Replication Detailed'))
    if (sub)
      sub.lines = [
        '2026-01-01   00:00:00     1   10   0   10   9   8   7   6   5   Wed Dec 31 22:00',
      ]
    expect(extractReplicationDetail(snap)?.rows[0]?.lagHours).toBe(2)
  })
  it('does not roll back a year on a small clock skew', () => {
    const snap = load('asup-resilience.txt')
    const sub = snap.sections
      .flatMap((s) => s.subsections)
      .find((s) => s.title.startsWith('Replication Detailed'))
    if (sub)
      sub.lines = [
        '2026-01-01   00:00:00     1   10   0   10   9   8   7   6   5   Thu Jan  1 00:30',
      ]
    expect(extractReplicationDetail(snap)?.rows[0]?.lagHours).toBeUndefined()
  })
  it('keeps the row time and picks the newest row of a day', () => {
    expect(d?.rows[0]?.time).toBeDefined()
    expect(
      latestRow([
        { ctx: 1, date: '2026-01-01', time: '09:00' },
        { ctx: 1, date: '2026-01-01', time: '18:00' },
        { ctx: 1, date: '2026-01-01', time: '03:00' },
      ])?.time,
    ).toBe('18:00')
  })
  it('throttle scheduled is unknown when the wording is not recognised', () => {
    const snap = load('asup-resilience.txt')
    const sub = snap.sections
      .flatMap((s) => s.subsections)
      .find((s) => s.title.startsWith('Replication Throttle'))
    if (sub) sub.lines = ['Throttle: Default', 'Actual throttle value: 10 Mbps']
    expect(extractReplicationDetail(snap)?.throttle).toEqual({ limit: '10', scheduled: undefined })
  })
  it('reads an unscheduled unlimited throttle', () => {
    expect(d?.throttle).toEqual({ scheduled: false, limit: 'unlimited' })
  })
  it('is undefined on the 7.x fixture', () => {
    expect(extractReplicationDetail(load('asup-resilience-7x.txt'))).toBeUndefined()
  })
})
