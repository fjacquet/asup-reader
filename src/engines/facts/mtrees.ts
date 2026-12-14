import type { AsupSnapshot } from '@/types/asup'
import type { CompWindow, Mtree } from '@/types/facts'
import { findSubsection, num } from './lookup'

function win(c: string[]): CompWindow | undefined {
  const w: CompWindow = {
    preCompGiB: num(c[0]),
    postCompGiB: num(c[1]),
    globalFactor: num(c[2]),
    localFactor: num(c[3]),
    totalFactor: num(c[4]?.split('(')[0]),
  }
  return Object.values(w).every((v) => v === undefined) ? undefined : w
}

export function extractMtrees(snap: AsupSnapshot): Mtree[] {
  const byPath = new Map<string, Mtree>()
  const get = (path: string): Mtree => {
    let m = byPath.get(path)
    if (!m) {
      m = { path }
      byPath.set(path, m)
    }
    return m
  }
  const rows = (...titles: string[]) =>
    titles
      .flatMap((t) => findSubsection(snap, t)?.lines ?? [])
      .map((l) => l.trim().split(/\s+/))
      .filter((c) => c[0]?.startsWith('/'))

  for (const c of rows('Mtree List')) {
    const m = get(c[0] ?? '')
    m.preCompGiB = num(c[1])
    m.status = c[2]
  }
  for (const c of rows('Mtree Show Compression')) {
    const m = get(c[0] ?? '')
    m.comp24h = win(c.slice(1, 6))
    m.comp7d = win(c.slice(6, 11))
  }
  let cur: Mtree | undefined
  for (const line of findSubsection(snap, 'Mtree Retention-lock Status')?.lines ?? []) {
    const h = /^Mtree:\s+(\S+)/.exec(line)
    if (h?.[1]) cur = get(h[1])
    const v = /^Retention-lock\s{2,}(\S.*?)\s*$/.exec(line)
    if (cur && v?.[1]) {
      cur.retentionLock = v[1]
      cur.retentionLockEnabled = v[1].startsWith('enabled')
    }
    const mode = /^Retention-lock mode\s{2,}(\S+)/.exec(line)?.[1]?.toLowerCase()
    if (cur && mode)
      cur.lockMode =
        mode === 'governance' || mode === 'compliance'
          ? mode
          : /^(n\/a|none|disabled)$/.test(mode)
            ? 'none'
            : undefined
  }
  for (const c of rows('Snapshot List Summary', 'Snapshots Summary:')) {
    const [total, notExpired, expired] = [num(c[1]), num(c[2]), num(c[3])]
    if (total !== undefined && notExpired !== undefined && expired !== undefined)
      get(c[0] ?? '').snapshots = { total, notExpired, expired }
  }
  return [...byPath.values()]
}
