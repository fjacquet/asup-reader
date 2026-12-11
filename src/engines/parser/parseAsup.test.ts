import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AsupParseError, parseAsup } from './parseAsup'

const text = readFileSync(new URL('../../test/fixtures/asup-minimal.txt', import.meta.url), 'utf8')

function reasonOf(fn: () => unknown) {
  try {
    fn()
  } catch (e) {
    if (e instanceof AsupParseError) return e.reason
  }
  return undefined
}

describe('parseAsup', () => {
  it('extracts identity', () => {
    const { identity } = parseAsup('x', text)
    expect(identity).toMatchObject({
      serial: 'TST0000000001',
      chassisSerial: 'CHS0000000001',
      serviceTag: 'SVC0001',
      model: 'DD9900',
      ddosVersion: '8.3.1.20-1208918',
      hostname: 'dd-test-a',
      generatedEpoch: 1796967999,
      haEnabled: false,
    })
    expect(identity.uptime?.startsWith('06:46:46 up 148 days')).toBe(true)
  })

  it('has no warnings for a clean file', () => {
    const s = parseAsup('x', text)
    expect(s.warnings).toEqual([])
    expect(s.sections.length).toBe(5)
  })

  it('CRLF gives the same snapshot', () => {
    expect(parseAsup('x', text.replaceAll('\n', '\r\n'))).toEqual(parseAsup('x', text))
  })

  it('flags truncated', () => {
    const cut = text
      .replace('Telemetry-Truncated: false', 'Telemetry-Truncated: true')
      .split('\n')
      .slice(0, 30)
      .join('\n')
    const s = parseAsup('x', cut)
    expect(s.warnings).toContainEqual({ message: 'truncated' })
    expect(s.identity.serial).toBe('TST0000000001')
  })

  it('flags truncated when the [EOF] marker is missing, even if the flag is false', () => {
    const cut = text.split('\n').slice(0, 30).join('\n')
    const s = parseAsup('x', cut)
    expect(s.warnings).toEqual([{ message: 'truncated' }])
  })

  it('rejects non-ASUP text', () => {
    expect(reasonOf(() => parseAsup('x', 'hello world'))).toBe('not-asup')
  })

  it('rejects ASUP without serial', () => {
    const t = text
      .split('\n')
      .filter((l) => !/^(Telemetry-Serial:|SYSTEM_SERIALNO=)/.test(l))
      .join('\n')
    expect(reasonOf(() => parseAsup('x', t))).toBe('no-identity')
  })

  it('parses a full-size file quickly', () => {
    const body = text.slice(
      text.indexOf('==========  SERVER USAGE'),
      text.indexOf('==========  GENERAL STATUS'),
    )
    const bodyLines = body.split('\n').slice(1)
    const reps = Math.ceil(40000 / bodyLines.length)
    const big = [text, ...Array.from({ length: reps }, () => bodyLines.join('\n'))].join('\n')
    expect(big.split('\n').length).toBeGreaterThanOrEqual(40000)
    const t0 = performance.now()
    parseAsup('x', big)
    expect(performance.now() - t0).toBeLessThan(2000)
  })
})
