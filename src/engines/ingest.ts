import type { AsupSnapshot, FailedFile, IngestResult, SnapshotDigest } from '@/types/asup'
import type { FiferExport } from '@/types/fifer'
import { digestSnapshot } from './digest'
import { decodeInput, isZip, keepEntry } from './parser/decode'
import { FiferParseError, looksLikeFifer, parseFifer } from './parser/fifer'
import { AsupParseError, parseAsup } from './parser/parseAsup'
import { type ByteSource, listZip, readEntry, type ZipEntry } from './zip'

export const countSystems = (r: IngestResult): number => r.systems.length + r.fifer.length

// First entry of an Office workbook (zip): small, read whole by the fifer parser.
const OFFICE_ENTRY = /^(xl\/|docProps\/|_rels\/|\[Content_Types\]\.xml$)/

type Input = { name: string; bytes: Uint8Array }
type Group = { digests: Map<string, SnapshotDigest>; latest: AsupSnapshot }

// Incremental ingest: feed files in bounded batches so the caller can release their bytes.
// Each parsed snapshot is reduced to a digest at once; only the newest raw one is kept per serial.
export function createIngest(): {
  add(files: Input[]): void
  /** One input read on demand; a zip is unpacked and digested entry by entry, never held whole. */
  addSource(name: string, src: ByteSource): Promise<void>
  /** Items looked at and items digested; seen = ingested + failed files, nothing vanishes. */
  stats(): { entriesSeen: number; entriesIngested: number }
  result(): IngestResult
} {
  const failedFiles: FailedFile[] = []
  const bySerial = new Map<string, Group>()
  const fiferBySerial = new Map<string, FiferExport>()

  let seen = 0
  let ok = 0
  const add = (files: Input[]) => {
    for (const { name, bytes } of files) {
      if (looksLikeFifer(bytes)) {
        seen++
        try {
          const e = parseFifer(name, bytes)
          const prev = fiferBySerial.get(e.identity.serial)
          if (!prev || e.identity.generatedEpoch > prev.identity.generatedEpoch)
            fiferBySerial.set(e.identity.serial, e)
          ok++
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
        seen++
        failedFiles.push({
          file: name,
          reason: 'unreadable',
          detail: e instanceof Error ? e.message : String(e),
        })
        continue
      }
      if (decoded.length === 0) {
        seen++
        failedFiles.push({ file: name, reason: 'not-asup' })
      }
      for (const d of decoded) {
        seen++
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
          ok++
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

  // A zip is read from its central directory, one entry at a time: the entry is inflated, parsed and
  // digested before the next is read, so memory holds one entry whatever the archive size.
  const addZip = async (name: string, src: ByteSource) => {
    let entries: ZipEntry[]
    try {
      entries = await listZip(src)
    } catch (e) {
      seen++
      unreadable(name, e)
      return
    }
    // An xlsx (fifer export) is a zip too, small, and read whole by its own parser.
    if (entries.some((e) => OFFICE_ENTRY.test(e.path))) {
      add([{ name, bytes: await src.read(0, src.size) }])
      return
    }
    for (const e of entries) {
      if (!keepEntry(e.path)) continue
      const label = `${name}/${e.path}`
      let bytes: Uint8Array
      try {
        bytes = await readEntry(src, e)
      } catch (err) {
        seen++
        unreadable(label, err)
        continue
      }
      add([{ name: label, bytes }])
    }
  }

  const addSource = async (name: string, src: ByteSource) => {
    const head = await src.read(0, 4)
    if (isZip(head)) return addZip(name, src)
    add([{ name, bytes: await src.read(0, src.size) }])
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
  const stats = () => ({ entriesSeen: seen, entriesIngested: ok })
  return { add, addSource, stats, result }
}

export function ingestAsups(files: Input[]): IngestResult {
  const ing = createIngest()
  ing.add(files)
  return ing.result()
}
