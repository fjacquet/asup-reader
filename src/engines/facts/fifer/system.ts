import { fiferKv, fiferRows, num } from '@engines/parser/fifer'
import type { Certificate, Ntp, Port, Security } from '@/types/facts'
import type { FiferExport } from '@/types/fifer'

const bool = (s: string | undefined): boolean | undefined => {
  const v = s?.trim().toLowerCase()
  return v === 'true' || v === 'yes' ? true : v === 'false' || v === 'no' ? false : undefined
}
const text = (s: string | undefined): string | undefined => {
  const v = s?.trim()
  return v && v.toLowerCase() !== 'n/a' ? v : undefined
}
/** true if any flag is true, false if all known false, else unknown. */
const anyOf = (flags: (boolean | undefined)[]): boolean | undefined =>
  flags.includes(true) ? true : flags.every((f) => f === false) ? false : undefined

export function extractPorts(e: FiferExport): Port[] {
  return fiferRows(e, 'IP Connections').map((r) => {
    const mtu = num(r.MTU)
    return {
      name: r.Port ?? '',
      speed: text(r.Speed),
      supportedSpeeds: text(r['Supported Speeds']),
      linkUp: bool(r['Link Status']),
      adminUp: bool(r.Enabled),
      state: text(r.State),
      mtu: mtu || undefined, // 0 = not applicable
      rxPackets: num(r['Receive Packets']),
      txPackets: num(r['Transmit Packets']),
      rxErrors: num(r['Receive Errors']),
      rxDropped: num(r['Receive Dropped']),
      txErrors: num(r['Transmit Errors']),
      txDropped: num(r['Transmit Dropped']),
    }
  })
}

export function extractCertificates(e: FiferExport): Certificate[] {
  return fiferRows(e, 'Certificates').map((r) => ({
    kind: r.Type ?? '',
    subject: r['Issued To'] ?? '',
    validUntil: text(r['Valid Until'])?.replace(' ', 'T'),
  }))
}

const SERVICES = ['ssh', 'telnet', 'ftp', 'ftps', 'http', 'https', 'scp']

export function extractSecurity(e: FiferExport): Security {
  const sec = fiferKv(e, 'Security Configuration')
  const gen = fiferKv(e, 'General Configuration')
  const on = Object.fromEntries(Object.entries(gen).map(([k, v]) => [k.toLowerCase(), v]))
  return {
    tlsVersion: text(sec['TLS Version']),
    encryptionEnabled: bool(gen['Active Tier Encryption Enabled']),
    mfaEnforced: anyOf([bool(sec['MFA RSA SecureID Enabled']), bool(sec['MFA TOTP Enabled'])]),
    ssoEnabled: anyOf([bool(sec['OIDC SSO Enabled']), bool(sec['SAML SSO Enabled'])]),
    ddboostFileReplEncryption: bool(sec['DDBOOST File Replication Encryption Enabled']),
    servicesEnabled: SERVICES.filter((s) => bool(on[`${s} enabled`]) === true).sort(),
  }
}

export function extractNtp(e: FiferExport): Ntp | undefined {
  const gen = fiferKv(e, 'General Configuration')
  const enabled = bool(gen['NTP Enabled'])
  const lastSyncServer = text(gen['NTP Last Synchronized Server'])
  return enabled === undefined && lastSyncServer === undefined
    ? undefined
    : { enabled, lastSyncServer }
}
