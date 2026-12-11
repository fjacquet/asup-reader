import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runCli } from './deck'

const fixture = 'src/test/fixtures/asup-rich.txt'
let dir: string

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'asup-deck-'))
  vi.spyOn(process.stdout, 'write').mockImplementation(() => true)
  vi.spyOn(process.stderr, 'write').mockImplementation(() => true)
})
afterEach(() => {
  vi.restoreAllMocks()
  rmSync(dir, { recursive: true, force: true })
})

describe('asup-deck', () => {
  it('writes a pptx (and an xlsx with --xlsx)', async () => {
    const pptx = join(dir, 'd.pptx')
    const xlsx = join(dir, 'w.xlsx')
    expect(await runCli([fixture, '--out', pptx, '--xlsx', xlsx, '--lang', 'en'])).toBe(0)
    expect(Object.keys(unzipSync(new Uint8Array(readFileSync(pptx))))).toContain(
      '[Content_Types].xml',
    )
    expect(existsSync(xlsx)).toBe(true)
  })

  it.each([
    ['bad --out', ['--out', 'x.txt']],
    ['bad --xlsx', ['--xlsx', 'x.csv']],
    ['bad --lang', ['--lang', 'de']],
    ['--out equals input', ['--out', fixture]],
    ['--xlsx equals input', ['--xlsx', fixture]],
  ])('refuses %s with exit 2', async (_n, args) => {
    expect(await runCli([fixture, ...args])).toBe(2)
  })

  it('rejects an unknown flag, naming it', async () => {
    expect(await runCli([fixture, '--output', 'x.pptx'])).toBe(2)
    expect(vi.mocked(process.stderr.write).mock.calls.join('')).toContain(
      'unknown option: --output',
    )
  })

  it('refuses no files', async () => {
    expect(await runCli([])).toBe(2)
  })

  it('exits 1 on a non-ASUP file', async () => {
    const f = join(dir, 'x.txt')
    writeFileSync(f, 'hello')
    expect(await runCli([f])).toBe(1)
    expect(existsSync(join(dir, 'x_deck.pptx'))).toBe(false)
  })
})
