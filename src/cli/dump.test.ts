import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runCli } from './dump'

const fixture = 'src/test/fixtures/asup-minimal.txt'
let out: string
let err: string
let dir: string

beforeEach(() => {
  out = ''
  err = ''
  dir = mkdtempSync(join(tmpdir(), 'asup-dump-'))
  vi.spyOn(process.stdout, 'write').mockImplementation((s) => {
    out += String(s)
    return true
  })
  vi.spyOn(process.stderr, 'write').mockImplementation((s) => {
    err += String(s)
    return true
  })
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

describe('asup-dump', () => {
  it('prints usage and exits 2 without files', async () => {
    expect(await runCli([])).toBe(2)
    expect(err).toContain('usage')
  })

  it('summarises the fixture', async () => {
    expect(await runCli([fixture])).toBe(0)
    expect(out).toContain(
      'TST0000000001  dd-test-a  DD9900  DD OS 8.3.1.20-1208918  snapshots=1  sections=5  tables=2  warnings=0',
    )
  })

  it('exits 1 and reports a non-ASUP file', async () => {
    const f = join(dir, 'x.txt')
    writeFileSync(f, 'hello')
    expect(await runCli([f])).toBe(1)
    expect(err).toContain('not-asup')
  })

  it('writes JSON with --json', async () => {
    const j = join(dir, 'o.json')
    expect(await runCli([fixture, '--json', j])).toBe(0)
    expect(JSON.parse(readFileSync(j, 'utf8')).systems[0].serial).toBe('TST0000000001')
  })

  it('rejects --json without a .json value', async () => {
    expect(await runCli([fixture, '--json'])).toBe(2)
    expect(err).toContain('usage')
  })

  it('refuses --json that would swallow an input file', async () => {
    const a = join(dir, 'a.txt')
    const b = join(dir, 'b.txt')
    writeFileSync(a, 'keep')
    writeFileSync(b, 'keep')
    expect(await runCli(['--json', a, b])).toBe(2)
    expect(readFileSync(a, 'utf8')).toBe('keep')
  })

  it('survives an unreadable path', async () => {
    expect(await runCli([fixture, join(dir, 'nope.txt')])).toBe(0)
    expect(err).toContain('unreadable')
  })

  it('prints findings with --findings', async () => {
    expect(await runCli(['src/test/fixtures/asup-rich.txt', '--findings'])).toBe(0)
    expect(out).toContain('  [orange] security/encryption security.encryption')
    expect(out).not.toContain('retentionLock')
    expect(out).not.toContain('  projection:') // one file has no exact history to regress
  })
})
