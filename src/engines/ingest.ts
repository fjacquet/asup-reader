import { Unzip, UnzipInflate } from 'fflate'
import type { AsupSnapshot, FailedFile, IngestResult, SnapshotDigest } from '@/types/asup'
import type { FiferExport } from '@/types/fifer'
import { digestSnapshot } from './digest'
import { decodeInput, isZip, keepEntry } from './parser/decode'
import { FiferParseError, looksLikeFifer, parseFifer } from './parser/fifer'
import { AsupParseError, parseAsup } from './parser/parseAsup'

export const countSystems = (r: IngestResult): number => r.systems.length + r.fifer.length

// First entry of an Office workbook (zip): small, read whole by the fifer parser.
const OFFICE_ENTRY = /^(xl\/|docProps\/|_rels\/|\[Content_Types\]\.xml$)/

type Input = { name: string; bytes: Uint8Array }
type Group = { digests: Map<string, SnapshotDigest>; latest: AsupSnapshot }

// Incremental ingest: feed files in bounded batches so the caller can release their bytes.
// Each parsed snapshot is reduced to a digest at once; only the newest raw one is kept per serial.
export function createIngest(): {
  add(files: Input[]): void
  /** Chunks of one input; a zip is unpacked and digested entry by entry, never held whole. */
  addStream(name: string, chunks: AsyncIterable<Uint8Array>): Promise<void>
  result(): IngestResult
} {
  const failedFiles: FailedFile[] = []
  const bySerial = new Map<string, Group>()
  const fiferBySerial = new Map<string, FiferExport>()

  const add = (files: Input[]) => {
    for (const { name, bytes } of files) {
      if (looksLikeFifer(bytes)) {
        try {
          const e = parseFifer(name, bytes)
          const prev = fiferBySerial.get(e.identity.serial)
          if (!prev || e.identity.generatedEpoch > prev.identity.generatedEpoch)
            fiferBySerial.set(e.identity.serial, e)
        } catch (e) {
          failedFiles.push(
            e instanceof FiferParseError
              ? {
                  file: name,
                  reason: e.reason,
                  ...(e.reason === 'no-identity' && { detail: e.message }),
                }
              : {
                  file: name,
                  reason: 'unreadable',
                  detail: e instanceof Error ? e.message : String(e),
                },
          )
        }
        continue
      }
      let decoded: ReturnType<typeof decodeInput>
      try {
        decoded = decodeInput(name, bytes)
      } catch (e) {
        failedFiles.push({
          file: name,
          reason: 'unreadable',
          detail: e instanceof Error ? e.message : String(e),
        })
        continue
      }
      if (decoded.length === 0) failedFiles.push({ file: name, reason: 'not-asup' })
      for (const d of decoded) {
        try {
          const snap = parseAsup(d.name, d.text)
          const dg = digestSnapshot(snap)
          const g = bySerial.get(snap.identity.serial)
          if (!g) {
            bySerial.set(snap.identity.serial, { digests: new Map([[dg.date, dg]]), latest: snap })
          } else {
            // One digest per local day, the later epoch wins; equal epoch is a duplicate.
            const prev = g.digests.get(dg.date)
            if (!prev || dg.epoch > prev.epoch) g.digests.set(dg.date, dg)
            if (snap.identity.generatedEpoch > g.latest.identity.generatedEpoch) g.latest = snap
          }
        } catch (e) {
          failedFiles.push(
            e instanceof AsupParseError
              ? {
                  file: d.name,
                  reason: e.reason,
                  ...(e.reason === 'no-identity' && { detail: e.message }),
                }
              : {
                  file: d.name,
                  reason: 'unreadable',
                  detail: e instanceof Error ? e.message : String(e),
                },
          )
        }
      }
    }
  }

  const unreadable = (file: string, e: unknown) =>
    failedFiles.push({
      file,
      reason: 'unreadable',
      detail: e instanceof Error ? e.message : String(e),
    })

  const join = (parts: Uint8Array[]): Uint8Array => {
    const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const p of parts) {
      out.set(p, at)
      at += p.length
    }
    return out
  }

  // fflate's Unzip handles zip64 and data-descriptor entries. push() is synchronous, so an entry
  // is inflated, parsed and digested before the next one is read: strictly one at a time.
  const unpack = (name: string, first: Uint8Array, rest: AsyncIterator<Uint8Array>) => {
    // An xlsx (fifer export) is a zip too, recognised by its first entry.
    let workbook = false
    let decided = false
    const unzip = new Unzip((entry) => {
      workbook ||= !decided && OFFICE_ENTRY.test(entry.name)
      decided = true
      if (workbook) return
      const label = `${name}/${entry.name}`
      if (!keepEntry(entry.name)) return
      const parts: Uint8Array[] = []
      let failed = false
      entry.ondata = (e, chunk, final) => {
        if (failed) return
        if (e) {
          failed = true
          unreadable(label, e)
          return
        }
        parts.push(chunk)
        if (final) add([{ name: label, bytes: join(parts) }])
      }
      entry.start()
    })
    unzip.register(UnzipInflate)
    return async () => {
      try {
        // Chunks are kept only until the first entry shows whether this is a workbook.
        const seen: Uint8Array[] = []
        let chunk: Uint8Array | undefined = first
        while (chunk) {
          const next: IteratorResult<Uint8Array> = await rest.next()
          if (!decided) seen.push(chunk)
          unzip.push(chunk, next.done === true)
          if (decided && !workbook) seen.length = 0
          if (workbook) {
            if (!next.done) seen.push(next.value)
            for (let r = next.done ? next : await rest.next(); !r.done; r = await rest.next())
              seen.push(r.value)
            add([{ name, bytes: join(seen) }])
            return
          }
          chunk = next.done ? undefined : next.value
        }
      } catch (e) {
        unreadable(name, e)
      }
    }
  }

  const addStream = async (name: string, chunks: AsyncIterable<Uint8Array>) => {
    const it = chunks[Symbol.asyncIterator]()
    // The first four bytes tell a zip from anything else.
    const head: Uint8Array[] = []
    let len = 0
    while (len < 4) {
      const r = await it.next()
      if (r.done) break
      head.push(r.value)
      len += r.value.length
    }
    const first = join(head)
    if (isZip(first)) return unpack(name, first, it)()
    const parts = [first]
    for (let r = await it.next(); !r.done; r = await it.next()) parts.push(r.value)
    add([{ name, bytes: join(parts) }])
  }

  const result = (): IngestResult => {
    const systems = [...bySerial].map(([serial, g]) => ({
      serial,
      digests: [...g.digests.values()].sort((a, b) => a.epoch - b.epoch),
      latest: g.latest,
    }))
    systems.sort((a, b) => a.latest.identity.hostname.localeCompare(b.latest.identity.hostname))
    const fifer = [...fiferBySerial.values()].sort((a, b) =>
      a.identity.hostname.localeCompare(b.identity.hostname),
    )
    return { systems, fifer, failedFiles: [...failedFiles] }
  }
  return { add, addStream, result }
}

export function ingestAsups(files: Input[]): IngestResult {
  const ing = createIngest()
  ing.add(files)
  return ing.result()
}
