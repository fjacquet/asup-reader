import type { AsupSnapshot } from '@/types/asup'
import type { Certificate, Ntp, ReplicationContext, Security } from '@/types/facts'
import { findSubsection, parseKeyValues, parseRegistry } from './lookup'

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

// 'Fri Sep 03 13:50:31 2027' -> '2027-09-03T13:50:31' (string conversion, no Date)
function toIso(s: string | undefined): string | undefined {
  const m = /^\w{3}\s+(\w{3})\s+(\d{1,2})\s+(\d{2}:\d{2}:\d{2})\s+(\d{4})$/.exec(s?.trim() ?? '')
  const mon = MONTHS.indexOf(m?.[1] ?? '')
  if (!m || mon < 0) return undefined
  return `${m[4]}-${String(mon + 1).padStart(2, '0')}-${(m[2] ?? '').padStart(2, '0')}T${m[3]}`
}

export function extractCertificates(snap: AsupSnapshot): Certificate[] {
  const out: Certificate[] = []
  for (const title of [
    'Adminaccess Certificate Show Detailed Host',
    'Adminaccess Certificate Show Detailed CA',
  ]) {
    const sub = findSubsection(snap, title)
    if (!sub) continue
    const kv = parseKeyValues(sub.lines)
    const subject = kv['Subject/Issued To']
    if (kv.Type === undefined || subject === undefined) continue
    const validUntil = toIso(kv['Valid Until'])
    out.push({ kind: kv.Type, subject, ...(validUntil && { validUntil }) })
  }
  return out
}

export function extractSecurity(snap: AsupSnapshot): Security {
  const out: Security = { servicesEnabled: [] }
  const enc = findSubsection(snap, 'Filesystem Encryption Status')
    ?.lines.map((l) => /Encryption enabled:\s+(yes|no)\b/.exec(l)?.[1])
    .find((v) => v !== undefined)
  if (enc) out.encryptionEnabled = enc === 'yes'

  const tls = findSubsection(snap, 'Adminaccess Option Show')
    ?.lines.map((l) => /^\s*tls-version\s+(\S+)/.exec(l)?.[1])
    .find((v) => v !== undefined)
  if (tls) out.tlsVersion = tls

  const reg = parseRegistry(snap)
  if (reg['security.mfa.enforce_flag'] !== undefined)
    out.mfaEnforced = reg['security.mfa.enforce_flag'] === 'true'
  if (reg['config_master.oidc_sso.enabled'] !== undefined)
    out.ssoEnabled = reg['config_master.oidc_sso.enabled'] === 'true'
  const prefix = 'config_master.services.'
  out.servicesEnabled = Object.entries(reg)
    .filter(
      ([k, v]) => k.startsWith(prefix) && !k.slice(prefix.length).includes('.') && v === 'true',
    )
    .map(([k]) => k.slice(prefix.length))
    .sort()

  const repl = findSubsection(snap, 'DDBOOST File-Replication Option Show')
    ?.lines.map((l) => /^\s*Encryption\s+(\S+)/.exec(l)?.[1])
    .find((v) => v !== undefined)
  if (repl) out.ddboostFileReplEncryption = repl === 'enabled'
  return out
}

export function extractNtp(snap: AsupSnapshot): Ntp | undefined {
  const sub = findSubsection(snap, 'Ntp Status')
  if (!sub) return undefined
  const kv = parseKeyValues(sub.lines)
  const out: Ntp = {}
  if (kv.Status !== undefined) out.enabled = kv.Status === 'Enabled'
  const server = kv['Clock Last Synchronized With Time Server']
  if (server !== undefined) out.lastSyncServer = server
  return out
}

export function extractReplication(snap: AsupSnapshot): ReplicationContext[] {
  const sub = findSubsection(snap, 'Replication Status')
  if (!sub) return []
  const blocks: string[][] = []
  for (const line of sub.lines) {
    if (/^\s*CTX:/.test(line)) blocks.push([])
    blocks.at(-1)?.push(line)
  }
  const out: ReplicationContext[] = []
  for (const b of blocks) {
    const kv = parseKeyValues(b)
    const ctx = Number(kv.CTX)
    if (!Number.isInteger(ctx)) continue
    const c: ReplicationContext = { ctx }
    if (kv.Mode !== undefined) c.mode = kv.Mode
    if (kv.Destination !== undefined) c.destination = kv.Destination
    if (kv['Connection Host'] !== undefined) c.connectionHost = kv['Connection Host']
    if (kv.Enabled !== undefined) c.enabled = kv.Enabled === 'yes'
    if (kv['Replication encryption'] !== undefined)
      c.encryption = kv['Replication encryption'] === 'enabled'
    if (kv.State !== undefined) c.state = kv.State
    if (kv.Error !== undefined) c.error = kv.Error
    if (kv.Connection !== undefined) c.connection = kv.Connection
    out.push(c)
  }
  return out
}
