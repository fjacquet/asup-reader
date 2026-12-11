import type { AsupSnapshot } from '@/types/asup'
import type {
  Availability,
  CapacityNow,
  Compression,
  CompWindow,
  ConsumptionPoint,
  Licenses,
} from '@/types/facts'
import { findSection, findSubsection, num, parseKeyValues } from './lookup'

const tokens = (s: string): string[] => s.trim().split(/\s+/)

export function extractCapacity(snap: AsupSnapshot): CapacityNow | undefined {
  const lines = findSection(snap, 'SERVER USAGE')?.lines ?? []
  const row = (label: string) => lines.find((l) => l.startsWith(label))
  const post = row('/data: post-comp')
  if (!post) return undefined
  const [size, used, avail, pct, cleanable] = tokens(post.slice('/data: post-comp'.length)).map(num)
  if (size === undefined || used === undefined || avail === undefined || pct === undefined)
    return undefined
  const pre = row('/data: pre-comp')
  return {
    sizeGiB: size,
    usedGiB: used,
    availGiB: avail,
    usedPct: pct,
    cleanableGiB: cleanable,
    preCompGiB: pre ? num(tokens(pre.slice('/data: pre-comp'.length))[1]) : undefined,
  }
}

function window(line: string | undefined, label: string): CompWindow | undefined {
  if (!line) return undefined
  const [pre, post, global, local, total] = tokens(line.trim().slice(label.length)).map(num)
  if ([pre, post, global, local, total].every((v) => v === undefined)) return undefined
  return {
    preCompGiB: pre,
    postCompGiB: post,
    globalFactor: global,
    localFactor: local,
    totalFactor: total,
  }
}

export function extractCompression(snap: AsupSnapshot): Compression | undefined {
  const sub = findSubsection(snap, 'Filesys Compression')
  if (!sub) return undefined
  const find = (prefix: string) => sub.lines.find((l) => l.trim().startsWith(prefix))
  const cur = find('Currently Used:')
  if (!cur) return undefined
  const [pre, post, , , total] = tokens(cur.trim().slice('Currently Used:*'.length)).map(num)
  return {
    preCompGiB: pre,
    postCompGiB: post,
    totalFactor: total,
    reductionPct: num(/\(([\d.]+)\)/.exec(cur)?.[1]),
    last24h: window(find('Last 24 hrs'), 'Last 24 hrs'),
    last7d: window(find('Last 7 days'), 'Last 7 days'),
  }
}

export function extractAvailability(snap: AsupSnapshot): Availability | undefined {
  const sub = findSubsection(snap, 'System Availability Metric')
  if (!sub) return undefined
  const kv = parseKeyValues(sub.lines)
  return {
    since: kv.Since,
    systemPct: num(kv['System availability']),
    systemExclControlledPct: num(kv['System availability excluding controlled downtime']),
    fsPct: num(kv['Filesystem availability']),
    fsExclControlledPct: num(kv['Filesystem availability excluding controlled downtime']),
  }
}

export function extractConsumption(
  snap: AsupSnapshot,
  which: 'daily' | 'weekly',
): ConsumptionPoint[] {
  const marker = `--- ${which} consumption ---`
  for (const sec of snap.sections) {
    const at = sec.lines.findIndex((l) => l.trim() === marker)
    if (at < 0) continue
    const out: ConsumptionPoint[] = []
    let started = false
    for (const line of sec.lines.slice(at + 1)) {
      if (!started) {
        started = /^-{3,}\s+-{3,}/.test(line.trim())
        continue
      }
      if (line.trim() === '') break
      const t = tokens(line)
      const [available, consumed, data, repl, ovhd, cleaned] = t.slice(2).map(num)
      if (
        !t[0] ||
        available === undefined ||
        consumed === undefined ||
        data === undefined ||
        repl === undefined ||
        ovhd === undefined ||
        cleaned === undefined
      )
        continue
      out.push({
        date: t[0].replaceAll('/', '-'),
        availableGiB: available,
        consumedGiB: consumed,
        dataGiB: data,
        replGiB: repl,
        ovhdGiB: ovhd,
        cleanedGiB: cleaned,
      })
    }
    return out
  }
  return []
}

export function extractLicenses(snap: AsupSnapshot): Licenses | undefined {
  const sub = findSubsection(snap, 'Licenses')
  if (!sub) return undefined
  const entries: Licenses['entries'] = []
  for (const line of sub.lines) {
    const m = /^\d+\s+(\S+)\s+.+?\s{2,}(\d[\d.,]*\s+\w+)\s+(\S+)\s+(\S+)\s+(\S+)/.exec(line)
    if (m?.[1] && m[2] && m[3] && m[4] && m[5])
      entries.push({ feature: m[1], capacity: m[2], type: m[3], state: m[4], expiration: m[5] })
  }
  const active = /Licensed Active Tier capacity:\s*([\d.,]+)\s*TiB/.exec(sub.lines.join('\n'))
  return { activeTierTiB: num(active?.[1]), entries }
}
