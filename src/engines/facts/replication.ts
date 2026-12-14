import type { AsupSnapshot } from '@/types/asup'
import type { ReplicationDetail } from '@/types/facts'
import { findSubsection, num } from './lookup'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const SYNC_RE = /([A-Z][a-z]{2})\s+([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2}):(\d{2})\s*$/
const FIRST_RE = /^\s*(\d{4}-\d{2}-\d{2})\s+(\d{2}:\d{2})(?::\d{2})?\s+(\d+)\s+(.*)$/
const CONT_RE = /^\s*(\d+)\s+([\d,].*)$/

/** Hours between the row time and the sync-as-of time (which carries no year). */
function lagHours(date: string, time: string, sync: RegExpExecArray): number | undefined {
  const month = MONTHS.indexOf(sync[2] ?? '')
  if (month < 0) return undefined
  const [y, mo, d] = date.split('-').map(Number) as [number, number, number]
  const [h, mi] = time.split(':').map(Number) as [number, number]
  const row = Date.UTC(y, mo - 1, d, h, mi)
  let at = Date.UTC(y, month, Number(sync[3]), Number(sync[4]), Number(sync[5]))
  if (at > row) at = Date.UTC(y - 1, month, Number(sync[3]), Number(sync[4]), Number(sync[5]))
  return Math.round(((row - at) / 3_600_000) * 100) / 100
}

export function extractReplicationDetail(snap: AsupSnapshot): ReplicationDetail | undefined {
  const hist = findSubsection(snap, 'Replication Detailed History')
  const thr = findSubsection(snap, 'Replication Throttle')
  if (!hist && !thr) return undefined
  const out: ReplicationDetail = { rows: [] }
  let date = ''
  let time = ''
  for (const line of hist?.lines ?? []) {
    const first = FIRST_RE.exec(line)
    const cont = first ? null : CONT_RE.exec(line)
    if (first) {
      date = first[1] ?? ''
      time = first[2] ?? ''
    }
    const ctx = Number((first ?? cont)?.[first ? 3 : 1])
    const rest = (first ? first[4] : cont?.[2]) ?? ''
    if (!date || !Number.isInteger(ctx) || (!first && !cont)) continue
    const sync = SYNC_RE.exec(rest)
    // Columns: Pre-Comp Written, Pre-Comp Remaining, Replicated Pre-Comp, Replicated Post-Comp, Network Sent, ...
    const n = rest.replace(SYNC_RE, '').trim().split(/\s+/)
    const row: ReplicationDetail['rows'][number] = { ctx, date }
    const pre = num(n[0])
    const net = num(n[4])
    if (pre !== undefined) row.preCompKB = pre
    if (net !== undefined) row.networkKB = net
    if (sync) {
      row.syncAsOf = `${sync[1]} ${sync[2]} ${sync[3]} ${sync[4]}:${sync[5]}`
      const lag = lagHours(date, time, sync)
      if (lag !== undefined) row.lagHours = lag
    }
    out.rows.push(row)
  }
  if (thr) {
    const limit = /Actual throttle value:\s*(\S+)/.exec(thr.lines.join('\n'))?.[1]
    if (limit) {
      out.throttle = {
        scheduled: !thr.lines.some((l) => /No scheduled throttle times/i.test(l)),
        limit,
      }
    }
  }
  return out
}
