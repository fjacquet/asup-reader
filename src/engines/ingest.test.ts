import { readFileSync } from 'node:fs'
import { gzipSync, strFromU8, strToU8, Zip, ZipDeflate, ZipPassThrough, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { FIFER_DEFAULT, fiferBytes } from '@/test/fifer'
import type { IngestResult, SystemHistory } from '@/types/asup'
import { countSystems, createIngest, ingestAsups } from './ingest'
import { type ByteSource, bytesSource } from './zip'

const base = readFileSync('src/test/fixtures/asup-minimal.txt', 'utf8')
const variant = (serial: string, host: string, epoch: number) =>
  base
    .replaceAll('TST0000000001', serial)
    .replaceAll('dd-test-a', host)
    .replaceAll('1796967999', String(epoch))
const file = (name: string, text: string) => ({ name, bytes: strToU8(text) })

const rich = readFileSync('src/test/fixtures/asup-rich.txt', 'utf8')
const richAt = (epoch: number) =>
  rich
    .replace(/GENERATED_EPOCH_TIME=\d+/, `GENERATED_EPOCH_TIME=${epoch}`)
    .replace(/GENERATED_ON=.*/, `GENERATED_ON=copy ${epoch}`)

const source = (bytes: Uint8Array): ByteSource => bytesSource(bytes)

/** Zip written by the streaming Zip class: every entry carries a data descriptor. */
function descriptorZip(files: Record<string, Uint8Array>, stored = false): Uint8Array {
  const out: Uint8Array[] = []
  const zip = new Zip((err, chunk) => {
    if (err) throw err
    out.push(chunk)
  })
  for (const [name, data] of Object.entries(files)) {
    const f = stored ? new ZipPassThrough(name) : new ZipDeflate(name)
    zip.add(f)
    f.push(data, true)
  }
  zip.end()
  const all = new Uint8Array(out.reduce((n, c) => n + c.length, 0))
  let at = 0
  for (const c of out) {
    all.set(c, at)
    at += c.length
  }
  return all
}

describe('addSource (zip read from its central directory)', () => {
  const day = (i: number) => 1796000000 + 43_200 + i * 86_400
  const pad = '\n# pad line to grow the entry\n'.repeat(500)
  const files = (n: number, newestFirst = false) =>
    Object.fromEntries(
      Array.from({ length: n }, (_, k) => {
        const i = newestFirst ? n - 1 - k : k
        return [`dir/r${day(i)}.txt`, strToU8(richAt(day(i)) + pad)]
      }),
    )
  const dates = (r: IngestResult) => r.systems[0]?.digests.map((d) => d.date)
  const oneShot = (input: Record<string, Uint8Array>) => {
    const ing = createIngest()
    ing.add(Object.entries(input).map(([name, bytes]) => ({ name, bytes })))
    return ing.result()
  }

  it.each([
    ['descriptor, oldest first', false, false],
    ['descriptor, newest first', true, false],
    ['descriptor, stored', false, true],
  ])(
    '%s: same digests as per-file ingest, nothing dropped',
    async (_n, newestFirst, stored) => {
      const input = files(40, newestFirst)
      const ing = createIngest()
      await ing.addSource('d.zip', source(descriptorZip(input, stored)))
      const r = ing.result()
      expect(dates(r)).toEqual(dates(oneShot(input)))
      expect(r.failedFiles).toEqual([])
      expect(ing.stats()).toEqual({ entriesSeen: 40, entriesIngested: 40 })
    },
    30_000,
  )

  it('an entry that holds zip signatures does not swallow the entries after it', async () => {
    const input = files(5)
    const [first] = Object.keys(input)
    input[first as string] = strToU8(
      `${richAt(day(0))}\n# PK\x03\x04\xff\xff\xff\xff PK\x07\x08 PK\x01\x02 PK\x05\x06\n`,
    )
    const ing = createIngest()
    await ing.addSource('s.zip', source(descriptorZip(input, true)))
    expect(ing.result().systems[0]?.digests).toHaveLength(5)
    expect(ing.result().failedFiles).toEqual([])
  })

  it('80 sized entries equal the one-shot result', async () => {
    const input = files(80)
    const ing = createIngest()
    await ing.addSource('big.zip', source(zipSync(input)))
    const r = ing.result()
    expect(r.systems[0]?.digests).toEqual(oneShot(input).systems[0]?.digests)
    expect(r.failedFiles).toEqual([])
  }, 30_000)

  it('a corrupt entry lands in failedFiles and the others still ingest', async () => {
    const input = files(3)
    const zip = zipSync(input)
    const name = Object.keys(input)[1] as string
    const at = zip.findIndex((_, i) => strFromU8(zip.subarray(i, i + name.length)) === name)
    const data = at + name.length // no extra field
    zip.fill(0xff, data, data + 40) // an invalid deflate block
    const ing = createIngest()
    await ing.addSource('c.zip', source(zip))
    const r = ing.result()
    expect(r.systems[0]?.digests).toHaveLength(2)
    expect(r.failedFiles.map((f) => f.file)).toEqual([`c.zip/${name}`])
    expect(r.failedFiles[0]?.reason).toBe('unreadable')
    const { entriesSeen, entriesIngested } = ing.stats()
    expect(entriesSeen).toBe(entriesIngested + r.failedFiles.length)
  })

  it('a non-asup entry is a failed file, an unsupported zip is one failed archive', async () => {
    const ing = createIngest()
    await ing.addSource('n.zip', source(zipSync({ 'a.txt': strToU8('hello'), ...files(1) })))
    await ing.addSource('bad.zip', source(strToU8('PK\x03\x04 not really a zip')))
    const r = ing.result()
    expect(r.failedFiles.map((f) => [f.file, f.reason])).toEqual([
      ['n.zip/a.txt', 'not-asup'],
      ['bad.zip', 'unreadable'],
    ])
    expect(ing.stats().entriesSeen).toBe(ing.stats().entriesIngested + r.failedFiles.length)
  })

  it('a plain file and a gzip file like a one-shot add', async () => {
    const ing = createIngest()
    await ing.addSource('a.txt', source(strToU8(richAt(1796000000))))
    await ing.addSource('b.txt.gz', source(gzipSync(strToU8(richAt(1796100000)))))
    expect(ing.result().systems[0]?.digests).toHaveLength(2)
  })

  it('an xlsx fifer export equals the one-shot result', async () => {
    const bytes = fiferBytes()
    const ing = createIngest()
    await ing.addSource('f.xlsx', source(bytes))
    expect(ing.result()).toEqual(ingestAsups([{ name: 'f.xlsx', bytes }]))
    expect(ing.result().fifer).toHaveLength(1)
  })

  it('keeps heap growth bounded over large entries', async () => {
    const big = Array.from({ length: 10_000 }, (_, i) => `# ${i} filler text of a large file`).join(
      '\n',
    )
    const n = 30
    const zip = descriptorZip(
      Object.fromEntries(
        Array.from({ length: n }, (_, i) => [`r${i}.txt`, strToU8(`${richAt(day(i))}\n${big}`)]),
      ),
    )
    const before = process.memoryUsage().heapUsed
    const ing = createIngest()
    await ing.addSource('big.zip', source(zip))
    expect(ing.result().systems[0]?.digests).toHaveLength(n)
    expect(process.memoryUsage().heapUsed - before).toBeLessThan(300 * 1024 * 1024)
  }, 30_000)
})

describe('ingestAsups', () => {
  it('keeps 50 digests and one raw snapshot, across batches', () => {
    const ing = createIngest()
    const epochs = Array.from({ length: 50 }, (_, i) => 1796000000 + i * 86_400)
    for (let i = 0; i < 50; i += 10)
      ing.add(epochs.slice(i, i + 10).map((e) => file(`r${e}.txt`, richAt(e))))
    const r = ing.result()
    const s = r.systems[0] as SystemHistory
    expect(r.systems).toHaveLength(1)
    expect(s.digests).toHaveLength(50)
    expect(s.latest.identity.generatedEpoch).toBe(epochs[49])
    expect(Object.keys(s).sort()).toEqual(['digests', 'latest', 'serial'])
    expect(JSON.stringify(s.digests)).not.toContain('"sections"')
    expect(r.fifer).toHaveLength(0)
  })

  it('createIngest over 3 batches equals ingestAsups of all files', () => {
    const files = [1796000000, 1796100000, 1796200000, 1796300000, 1796400000, 1796500000].map(
      (e) => file(`r${e}.txt`, richAt(e)),
    )
    files.push(file('junk.txt', 'hello'))
    const ing = createIngest()
    ing.add(files.slice(0, 2))
    ing.add(files.slice(2, 5))
    ing.add(files.slice(5))
    expect(ing.result()).toEqual(ingestAsups(files))
  })

  it('keeps the newest raw snapshot whatever the arrival order', () => {
    const r = ingestAsups([file('n.txt', richAt(1796100000)), file('o.txt', richAt(1796000000))])
    expect(r.systems[0]?.latest.identity.generatedEpoch).toBe(1796100000)
  })

  it('keeps one digest per local day, the later epoch winning', () => {
    const e = 1796000000
    const r = ingestAsups([file('b.txt', richAt(e + 9)), file('a.txt', richAt(e))])
    expect(r.systems[0]?.digests).toHaveLength(1)
    expect(r.systems[0]?.digests[0]?.epoch).toBe(e + 9)
  })

  it('groups two systems', () => {
    const r = ingestAsups([
      file('b.txt', variant('TST0000000002', 'dd-test-b', 1796967999)),
      file('a.txt', base),
    ])
    expect(r.systems.map((s) => s.latest.identity.hostname)).toEqual(['dd-test-a', 'dd-test-b'])
  })

  it('dedupes the same ASUP dropped twice', () => {
    const r = ingestAsups([file('a.txt', base), file('a2.txt', base)])
    expect(r.systems).toHaveLength(1)
    expect(r.systems[0]?.digests).toHaveLength(1)
  })

  it('dedupes an ASUP present loose and inside a zip', () => {
    const zip = zipSync({ 'a.txt': strToU8(base) })
    const r = ingestAsups([file('a.txt', base), { name: 'x.zip', bytes: zip }])
    expect(r.systems[0]?.digests).toHaveLength(1)
  })

  it('sorts digests and picks latest', () => {
    const r = ingestAsups([
      file('n.txt', base),
      file('o.txt', variant('TST0000000001', 'dd-test-a', 1796000000)),
    ])
    const s = r.systems[0] as SystemHistory
    expect(s.digests[0]?.epoch).toBe(1796000000)
    expect(s.latest.identity.generatedEpoch).toBe(1796967999)
  })

  it('keeps going past non-ASUP files', () => {
    const r = ingestAsups([
      file('a.txt', base),
      { name: 'report.xlsx', bytes: zipSync({ 'xl/workbook.xml': strToU8('<x/>') }) },
      file('notes.pdf', '%PDF-1.7'),
    ])
    expect(r.systems).toHaveLength(1)
    expect(r.failedFiles).toEqual([
      { file: 'report.xlsx', reason: 'not-asup' },
      { file: 'notes.pdf', reason: 'not-asup' },
    ])
  })

  it('reports unreadable archives', () => {
    const zip = zipSync({ 'a.txt': strToU8(base) })
    const r = ingestAsups([{ name: 'bad.zip', bytes: zip.slice(0, 10) }])
    expect(r.failedFiles[0]).toMatchObject({ file: 'bad.zip', reason: 'unreadable' })
  })

  it('reports the Zod detail for no-identity', () => {
    const t = base
      .split('\n')
      .filter((l) => !/^(Telemetry-Serial:|SYSTEM_SERIALNO=)/.test(l))
      .join('\n')
    const r = ingestAsups([file('a.txt', t)])
    expect(r.failedFiles[0]?.reason).toBe('no-identity')
    expect(r.failedFiles[0]?.detail).toBeTruthy()
  })

  describe('fifer', () => {
    const fx = (name: string, bytes = fiferBytes()) => ({ name, bytes })
    const withTime = (t: string) =>
      fiferBytes({
        'System Detail': (FIFER_DEFAULT['System Detail'] ?? []).map((r) =>
          r[0] === 'Report Generation Time' ? [r[0], t] : r,
        ),
      })

    it('ingests a fifer xlsx', () => {
      const r = ingestAsups([fx('x.xlsx')])
      expect(r.fifer).toHaveLength(1)
      expect(r.systems).toHaveLength(0)
      expect(r.failedFiles).toEqual([])
      expect(countSystems(r)).toBe(1)
    })

    it('dedupes by serial, the later report wins', () => {
      expect(ingestAsups([fx('x.xlsx'), fx('y.xlsx')]).fifer).toHaveLength(1)
      const r = ingestAsups([
        fx('new.xlsx', withTime('2026-12-11 10:00:00')),
        fx('old.xlsx', withTime('2026-12-01 10:00:00')),
      ])
      expect(r.fifer).toHaveLength(1)
      expect(r.fifer[0]?.fileName).toBe('new.xlsx')
      const rev = ingestAsups([
        fx('old.xlsx', withTime('2026-12-01 10:00:00')),
        fx('new.xlsx', withTime('2026-12-11 10:00:00')),
      ])
      expect(rev.fifer.map((e) => e.fileName)).toEqual(['new.xlsx'])
    })

    it('reports a workbook that sniffs as fifer but fails to parse as unreadable', () => {
      const wb = '<workbook><sheet name="System Detail"/><sheet name="Concerns"/></workbook>'
      const bytes = zipSync({
        'xl/workbook.xml': strToU8(wb),
        'xl/worksheets/sheet1.xml': strToU8('x'),
      })
      const r = ingestAsups([fx('bad.xlsx', bytes)])
      expect(r.fifer).toEqual([])
      expect(r.failedFiles[0]).toMatchObject({ file: 'bad.xlsx', reason: 'unreadable' })
    })

    it('leaves a non-fifer xlsx as not-asup', () => {
      const r = ingestAsups([
        { name: 'r.xlsx', bytes: zipSync({ 'xl/workbook.xml': strToU8('<x/>') }) },
      ])
      expect(r.failedFiles).toEqual([{ file: 'r.xlsx', reason: 'not-asup' }])
    })

    it('reports a truncated xlsx as unreadable', () => {
      const r = ingestAsups([fx('t.xlsx', fiferBytes().slice(0, 40))])
      expect(r.failedFiles[0]).toMatchObject({ file: 't.xlsx', reason: 'unreadable' })
    })

    it('reports a missing serial as no-identity', () => {
      const bytes = fiferBytes({
        'System Detail': (FIFER_DEFAULT['System Detail'] ?? []).filter(
          (r) => r[0] !== 'System Serial Number',
        ),
      })
      expect(ingestAsups([fx('n.xlsx', bytes)]).failedFiles[0]).toMatchObject({
        file: 'n.xlsx',
        reason: 'no-identity',
      })
    })

    it('returns an ASUP and a fifer together', () => {
      const r = ingestAsups([file('a.txt', base), fx('x.xlsx')])
      expect(r.systems).toHaveLength(1)
      expect(r.fifer).toHaveLength(1)
      expect(countSystems(r)).toBe(2)
    })
  })
})
