import { fiferRows, num, tbToGiB } from '@engines/parser/fifer'
import type { CompWindow, Mtree, ReplicationContext } from '@/types/facts'
import type { FiferExport } from '@/types/fifer'

const str = (s: string | undefined): string | undefined =>
  s && s.trim() !== '' && s.trim().toUpperCase() !== 'N/A' ? s : undefined

const gib = (s: string | undefined): number | undefined => {
  const n = num(s)
  return n === undefined ? undefined : tbToGiB(n)
}

// Enabled uses yes/no, Encryption enabled/disabled.
const flag = (s: string | undefined): boolean | undefined => {
  const v = str(s)?.toLowerCase()
  if (v === 'yes' || v === 'enabled') return true
  if (v === 'no' || v === 'disabled') return false
  return undefined
}

function window(r: Record<string, string>, label: string): CompWindow | undefined {
  const w: CompWindow = {
    preCompGiB: gib(r[`Active Pre-Comp ${label} (TB)`]),
    postCompGiB: gib(r[`Active Post-Comp ${label} (TB)`]),
    globalFactor: num(r[`Active Dedup Factor ${label} (X:1)`]),
    localFactor: num(r[`Active Compression Factor ${label} (X:1)`]),
    totalFactor: num(r[`Active Total Reduction ${label} (X:1)`]),
  }
  return Object.values(w).some((v) => v !== undefined) ? w : undefined
}

function snapshots(r: Record<string, string>): Mtree['snapshots'] {
  if (r['Total Snapshots']?.trim().toLowerCase() === 'none')
    return { total: 0, notExpired: 0, expired: 0 }
  const total = num(r['Total Snapshots'])
  const notExpired = num(r['Not Expired Snapshots'])
  const expired = num(r['Expired Snapshots'])
  return total === undefined || notExpired === undefined || expired === undefined
    ? undefined
    : { total, notExpired, expired }
}

export function extractMtrees(e: FiferExport): Mtree[] {
  return fiferRows(e, 'Mtrees').map((r) => {
    const retentionLock = str(r['Retention Lock Status'])
    return {
      path: r['MTree Name'] ?? '',
      preCompGiB: gib(r['Pre-Comp (TB)']),
      status: str(r.Status),
      retentionLock,
      retentionLockEnabled: retentionLock?.toLowerCase().startsWith('enabled'),
      snapshots: snapshots(r),
      comp24h: window(r, '24 Hours'),
      comp7d: window(r, '7 Days'),
    }
  })
}

// remote side only when the mode says which side we are; otherwise unknown
const remoteHost = (mode: string | undefined, r: Record<string, string>) =>
  mode === 'destination'
    ? str(r['Source Host'])
    : mode === 'source'
      ? str(r['Destination Host'])
      : undefined

export function extractReplication(e: FiferExport): ReplicationContext[] {
  return fiferRows(e, 'Mtree Replication').flatMap((r) => {
    const ctx = num(r.Context)
    if (ctx === undefined) return []
    const mode = str(r.Mode)
    return [
      {
        ctx,
        mode,
        destination: str(r['Destination Path']),
        connectionHost: remoteHost(mode, r),
        enabled: flag(r.Enabled),
        encryption: flag(r.Encryption),
        state: str(r.State),
        error: str(r.Error),
        connection: str(r['Connection Status']),
      },
    ]
  })
}
