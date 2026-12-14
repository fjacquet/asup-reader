import type { SnapshotDigest } from '@/types/asup'
import type { Fmt, SystemDeckData, Translate } from '@/types/deck'
import type { Finding, FindingLevel } from '@/types/facts'
import type { Chart, Level, Tone, View, ViewKind, ViewTable } from './types'

const TITLE_MAX = 90

/** Finding value as shown to the reader: capacities follow the unit and language choice. */
export const findingValue = (f: Finding, fmt: Fmt): string =>
  f.license ? `${fmt.gib(f.license.sizeGiB)} > ${fmt.gib(f.license.tierGiB)}` : f.value

export function worstLevel(findings: Finding[]): Level {
  if (findings.some((f) => f.level === 'red')) return 'red'
  return findings.some((f) => f.level === 'orange') ? 'orange' : 'ok'
}

/** Worst level of findings whose ruleId matches; unknown (grey) when there is no underlying data. */
export const levelOf = (findings: Finding[], rule: RegExp, known: boolean): Tone =>
  known ? worstLevel(findings.filter((f) => rule.test(f.ruleId))) : 'unknown'

/** Level of the worst finding of `ruleIds` naming `subject`; undefined when there is none. */
export function subjectTone(
  findings: Finding[],
  ruleIds: string[],
  subject: string,
): Tone | undefined {
  const level = worstLevel(
    findings.filter((f) => ruleIds.includes(f.ruleId) && f.subject === subject),
  )
  return level === 'ok' ? undefined : level
}

/** Severity word to tone; never ok, an unknown word is grey. */
export function severityTone(s: string): Tone {
  const k = s.toLowerCase()
  if (['critical', 'high', 'error', 'emergency', 'alert'].includes(k)) return 'red'
  if (['major', 'medium', 'warning'].includes(k)) return 'orange'
  return ['minor', 'low', 'notice', 'info'].includes(k) ? 'accent' : 'unknown'
}

const WORST: Tone[] = ['red', 'orange']

/** One doughnut slice per distinct label (count, first-seen order); undefined when empty. */
export function ring(items: { label: string; tone: Tone }[]): Chart | undefined {
  const slices: { label: string; value: number; tone: Tone }[] = []
  for (const { label, tone } of items) {
    const s = slices.find((x) => x.label === label)
    if (!s) slices.push({ label, value: 1, tone })
    else {
      s.value++
      // Worst wins, so a red item is never hidden in a calm slice.
      if (WORST.includes(tone) && !(s.tone === 'red' || (s.tone === 'orange' && tone === 'orange')))
        s.tone = tone
    }
  }
  return slices.length ? { kind: 'doughnut', slices } : undefined
}

export const countLevel = (findings: Finding[], level: FindingLevel): number =>
  findings.filter((f) => f.level === level).length

export const messageTitle = (host: string, message: string): string => {
  const s = `${host} — ${message}`
  return s.length > TITLE_MAX ? `${s.slice(0, TITLE_MAX - 1)}…` : s
}

export type SystemLevel = Level | 'unknown'

/** Worst finding level; an empty list on a fifer export with topics not provided is unknown, not ok. */
export function systemLevel(sys: SystemDeckData): SystemLevel {
  const worst = worstLevel(sys.analysis.findings)
  return worst === 'ok' && sys.fifer?.notProvided.length ? 'unknown' : worst
}

const RANK: SystemLevel[] = ['red', 'orange', 'unknown', 'ok']
export const worstOf = (levels: SystemLevel[]): SystemLevel =>
  RANK.find((l) => levels.includes(l)) ?? 'ok'

export const statusWord = (t: Translate, level: SystemLevel): string => t(`deck.status.${level}`)

export function uptimeDays(t: Translate, uptime: string | undefined): string {
  const n = /\bup\s+(\d+)\s+days?\b/.exec(uptime ?? '')?.[1]
  return n ? t('fleet.uptimeDays', { count: Number(n) }) : t('common.notAvailable')
}

export const na = (t: Translate, v: string | number | undefined): string =>
  v === undefined || v === '' ? t('common.notAvailable') : String(v)

export const yn = (t: Translate, v: boolean | undefined): string =>
  v === undefined ? t('common.notAvailable') : t(v ? 'common.yes' : 'common.no')

/** Removes columns whose every cell is empty or `na`; a table without rows keeps its columns. */
export function dropEmptyColumns(table: ViewTable, na: string): ViewTable {
  if (table.rows.length === 0) return table
  const keep = table.headers.map((_, j) => table.rows.some((r) => !['', na].includes(r[j] ?? '')))
  const pick = <T>(xs: T[]): T[] => xs.filter((_, j) => keep[j])
  return { ...table, headers: pick(table.headers), rows: table.rows.map(pick) }
}

export const emptyView = (id: string, kind: ViewKind, title: string): View => ({
  id,
  kind,
  title,
  tiles: [],
  charts: [],
  tables: [],
  facts: [],
  text: [],
  notes: [],
})

/** Empty detail view titled "host — message", or "host — topic" when the data gives no message. */
export const detailView = (
  sys: SystemDeckData,
  i: number,
  kind: ViewKind,
  message: string | undefined,
  topic: string,
): View =>
  emptyView(
    `s${i}-${kind}`,
    kind,
    messageTitle(sys.history.latest.identity.hostname, message ?? topic),
  )

/** One digest per day, the latest epoch of the day wins; oldest day first. */
export const dailyDigests = (digests: SnapshotDigest[]): SnapshotDigest[] => [
  ...new Map([...digests].sort((a, b) => a.epoch - b.epoch).map((d) => [d.date, d])).values(),
]

/**
 * Series in rank order, each kept only while at least two dates stay common to all kept ones;
 * the others are dropped, so one short-lived series never costs the whole chart.
 */
export function overlapping<T extends [string, ReadonlyMap<string, unknown>]>(
  ranked: T[],
): { kept: T[]; dates: string[]; dropped: number } {
  const kept: T[] = []
  let dates: string[] = []
  for (const e of ranked) {
    const next = (kept.length ? dates : [...e[1].keys()]).filter((d) => e[1].has(d))
    if (next.length >= 2) {
      kept.push(e)
      dates = next
    }
  }
  return { kept, dates: dates.sort(), dropped: ranked.length - kept.length }
}

const KEY_TONES = ['ok', 'orange', 'red', 'unknown'] as const

/** The tones used by cells, in severity-neutral reading order, as key entries. */
export const usedTones = (cells: { tone: Tone }[]): (typeof KEY_TONES)[number][] =>
  KEY_TONES.filter((k) => cells.some((c) => c.tone === k))

/** Generic colour key of a lights chart: one entry per used tone. */
export const toneKey = (t: Translate, cells: { tone: Tone }[]) =>
  usedTones(cells).map((tone) => ({ tone, label: t(`deck.legend.${tone}`) }))
