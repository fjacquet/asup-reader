import { parseFifer } from '@engines/parser/fifer'
import { describe, expect, it } from 'vitest'
import { fiferBytes } from '@/test/fifer'
import type { Sheets } from '@/types/fifer'
import { extractCertificates, extractNtp, extractPorts, extractSecurity } from './system'

const load = (over: Partial<Sheets> = {}) => parseFifer('f.xlsx', fiferBytes(over))
const exp = load()

describe('fifer system facts', () => {
  it('ports', () => {
    const [eth, bmc] = extractPorts(exp)
    expect(eth).toEqual({
      name: 'eth5a',
      speed: '25Gb/s',
      supportedSpeeds: '25Gb/s',
      linkUp: true,
      adminUp: true,
      state: 'running',
      mtu: 9000,
      rxPackets: 1000,
      txPackets: 2000,
      rxErrors: 0,
      rxDropped: 0,
      txErrors: 0,
      txDropped: 0,
    })
    expect(bmc?.name).toBe('bmc0a')
    for (const k of ['linkUp', 'adminUp', 'state', 'mtu', 'rxPackets', 'txDropped'] as const)
      expect(bmc?.[k]).toBeUndefined()
  })
  it('certificates', () => {
    expect(extractCertificates(exp)).toEqual([
      { kind: 'host', subject: 'dd-fifer-a', validUntil: '2027-09-03T13:50:31' },
    ])
  })
  it('security', () => {
    expect(extractSecurity(exp)).toEqual({
      tlsVersion: '1.2',
      encryptionEnabled: false,
      mfaEnforced: false,
      ssoEnabled: false,
      ddboostFileReplEncryption: false,
      servicesEnabled: ['https', 'ssh'],
    })
  })
  it('security with MFA/SSO rows absent', () => {
    const s = extractSecurity(load({ 'Security Configuration': [['Metric', 'Value']] }))
    expect(s.mfaEnforced).toBeUndefined()
    expect(s.ssoEnabled).toBeUndefined()
  })
  it('ntp', () => {
    expect(extractNtp(exp)).toEqual({ enabled: true, lastSyncServer: 'ntp.example.test' })
    expect(extractNtp(load({ 'General Configuration': [] }))).toBeUndefined()
  })
  it('missing optional sheets', () => {
    const e = load({ 'IP Connections': [], Certificates: [] })
    expect(extractPorts(e)).toEqual([])
    expect(extractCertificates(e)).toEqual([])
  })
})
