import {
  copyFileSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { strFromU8, unzipSync } from 'fflate'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fiferBytes } from '@/test/fifer'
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
    ['bad --lang', ['--lang', 'xx']],
    ['bad --units', ['--units', 'foo']],
  ])('refuses %s with exit 2', async (_n, args) => {
    expect(await runCli([fixture, ...args])).toBe(2)
  })

  it.each([
    ['--lang', 'de'],
    ['--units', 'decimal'],
  ])('accepts %s %s', async (flag, val) => {
    expect(await runCli([fixture, '--out', join(dir, 'a.pptx'), flag, val, '--quiet'])).toBe(0)
  })

  it('rejects an unknown flag, naming it', async () => {
    expect(await runCli([fixture, '--output', 'x.pptx'])).toBe(2)
    expect(vi.mocked(process.stderr.write).mock.calls.join('')).toContain(
      'unknown option: --output',
    )
  })

  it.each([
    ['--out', 'in.pptx'],
    ['--xlsx', 'in.xlsx'],
  ])('refuses %s equal to an input, without writing', async (flag, name) => {
    const f = join(dir, name)
    copyFileSync(fixture, f)
    const before = readFileSync(f)
    expect(await runCli([f, flag, f])).toBe(2)
    expect(vi.mocked(process.stderr.write).mock.calls.join('')).toContain(
      `output would overwrite input: ${f}`,
    )
    expect(readFileSync(f).equals(before)).toBe(true)
  })

  it.skipIf(process.platform !== 'darwin')('refuses a case-variant of an input', async () => {
    const f = join(dir, 'In.pptx')
    copyFileSync(fixture, f)
    expect(await runCli([f, '--out', join(dir, 'in.pptx')])).toBe(2)
  })

  it('refuses an output reaching an input through a symlinked directory', async () => {
    const f = join(dir, 'in.pptx')
    copyFileSync(fixture, f)
    const link = join(dir, 'link')
    symlinkSync(dir, link)
    expect(await runCli([f, '--out', join(link, 'in.pptx')])).toBe(2)
  })

  it('defaults --out to <dir of first input>/<basename>_deck.pptx', async () => {
    const f = join(dir, 'sys.txt')
    copyFileSync(fixture, f)
    expect(await runCli([f])).toBe(0)
    expect(existsSync(join(dir, 'sys_deck.pptx'))).toBe(true)
  })

  const slides = (p: string) =>
    Object.keys(unzipSync(new Uint8Array(readFileSync(p)))).filter((n) =>
      /^ppt\/slides\/slide\d+\.xml$/.test(n),
    )

  it('--no-annex yields fewer slides', async () => {
    const a = join(dir, 'a.pptx')
    const b = join(dir, 'b.pptx')
    expect(await runCli([fixture, '--out', a])).toBe(0)
    expect(await runCli([fixture, '--out', b, '--no-annex'])).toBe(0)
    expect(slides(b).length).toBeLessThan(slides(a).length)
  })

  it('--customer puts the name on the title slide', async () => {
    const p = join(dir, 'c.pptx')
    expect(await runCli([fixture, '--out', p, '--customer', 'Acme Corp'])).toBe(0)
    const files = unzipSync(new Uint8Array(readFileSync(p)))
    expect(strFromU8(files['ppt/slides/slide1.xml'] as Uint8Array)).toContain('Acme Corp')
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

  it('builds a deck from a fifer xlsx', async () => {
    const f = join(dir, 'fifer.xlsx')
    const out = join(dir, 'f.pptx')
    writeFileSync(f, fiferBytes())
    expect(await runCli([f, '--out', out, '--quiet'])).toBe(0)
    expect(readFileSync(out).length).toBeGreaterThan(0)
  })
})
