import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractCertificates, extractNtp, extractReplication, extractSecurity } from './security'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))
const rich = load('asup-rich.txt')
const minimal = load('asup-minimal.txt')

describe('security facts', () => {
  it('certificates', () => {
    expect(extractCertificates(rich)).toEqual([
      { kind: 'host', subject: 'ddtest-0001-b.________.____', validUntil: '2027-09-03T13:50:31' },
    ])
  })
  it('security', () => {
    expect(extractSecurity(rich)).toEqual({
      encryptionEnabled: false,
      tlsVersion: 'TLSv1.2',
      mfaEnforced: false,
      ssoEnabled: false,
      servicesEnabled: ['https', 'scp', 'ssh'],
      ddboostFileReplEncryption: false,
    })
  })
  it('ntp', () => {
    expect(extractNtp(rich)).toEqual({ enabled: true, lastSyncServer: '198.111.111.1' })
  })
  it('replication', () => {
    expect(extractReplication(rich)).toEqual([
      {
        ctx: 1,
        mode: 'destination',
        destination: 'mtree://ddtest-0001-b.________.____/data/col1/SysDR-R_host01zzz',
        connectionHost: 'ddtest-0001-a.________.____',
        enabled: true,
        encryption: false,
        state: 'normal',
        error: 'no error',
        connection: 'idle since Fri Dec 11 06:35:10',
      },
    ])
  })
  it('minimal fixture', () => {
    expect(extractSecurity(minimal)).toEqual({ servicesEnabled: [] })
    expect(extractCertificates(minimal)).toEqual([])
    expect(extractNtp(minimal)).toBeUndefined()
    expect(extractReplication(minimal)).toEqual([])
  })
})
