import type { AsupSnapshot } from '@/types/asup'
import type { Immutability, Mtree, ReplicationContext } from '@/types/facts'
import { findSubsection, num } from './lookup'
import { extractMtrees } from './mtrees'

const destPath = (d: string | undefined) => d?.replace(/^mtree:\/\/[^/]+/, '')

export function extractProtection(snap: AsupSnapshot, repl: ReplicationContext[]): Mtree[] {
  const mtrees = extractMtrees(snap)
  const quota = findSubsection(snap, 'Quota Show All')
  const quotas = new Map<string, boolean>()
  for (const l of quota?.lines ?? []) {
    const c = /^\s*(\/\S+)\s+(\S+)\s+(\S+)\s+(\S+)/.exec(l)
    if (c?.[1]) quotas.set(c[1], c[3] !== 'none' || c[4] !== 'none')
  }
  const hasRepl = findSubsection(snap, 'Replication Status') !== undefined
  const sources = repl.filter((c) => c.enabled === true && c.mode === 'source')
  for (const m of mtrees) {
    if (quota && quotas.has(m.path)) m.quotaSet = quotas.get(m.path) as boolean
    if (!hasRepl) continue
    // The ASUP never names a context's local mtree: only a matching destination path is decisive.
    m.replicated = sources.some((c) => destPath(c.destination) === m.path)
      ? true
      : sources.length === 0 && repl.every((c) => c.mode !== undefined && c.enabled !== undefined)
        ? false
        : 'unknown'
  }
  return mtrees
}

export function extractImmutability(snap: AsupSnapshot): Immutability | undefined {
  const out: Immutability = {}
  const usage = findSubsection(snap, 'RETENTION LOCK COMPLIANCE USAGE')
  for (const l of usage?.lines ?? []) {
    const m = /^\s*(Governance|Compliance):\s+(\S+)/.exec(l)
    const v = num(m?.[2])
    if (m && v !== undefined)
      out[m[1] === 'Governance' ? 'governanceMtrees' : 'complianceMtrees'] = v
  }
  for (const l of findSubsection(snap, 'System Compliance Status')?.lines ?? []) {
    const m = /^\s*System configuration state\s*:\s*(\S.*?)\s*$/.exec(l)
    if (m?.[1]) out.complianceState = m[1]
  }
  const cloud = findSubsection(snap, 'Cloud Status')
  if (cloud) {
    const text = cloud.lines.join('\n')
    // Only an explicit statement counts; any other wording stays unknown.
    if (/feature is disabled/i.test(text)) out.cloudTier = false
    else if (/feature is enabled/i.test(text)) out.cloudTier = true
  }
  return Object.keys(out).length ? out : undefined
}
