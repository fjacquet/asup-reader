import type { AsupSnapshot, FailedFile, IngestResult, SnapshotDigest } from '@/types/asup'
import type { FiferExport } from '@/types/fifer'
import { digestSnapshot } from './digest'
import { decodeInput } from './parser/decode'
import { FiferParseError, looksLikeFifer, parseFifer } from './parser/fifer'
import { AsupParseError, parseAsup } from './parser/parseAsup'

export const countSystems = (r: IngestResult): number => r.systems.length + r.fifer.length

type Input = { name: string; bytes: Uint8Array }
type Group = { digests: Map<string, SnapshotDigest>; latest: AsupSnapshot }

// Incremental ingest: feed files in bounded batches so the caller can release their bytes.
// Each parsed snapshot is reduced to a digest at once; only the newest raw one is kept per serial.
export function createIngest(): {
  add(files: Input[]): void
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
  return { add, result }
}

export function ingestAsups(files: Input[]): IngestResult {
  const ing = createIngest()
  ing.add(files)
  return ing.result()
}
