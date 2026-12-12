import type { AsupSnapshot, FailedFile, IngestResult } from '@/types/asup'
import type { FiferExport } from '@/types/fifer'
import { decodeInput } from './parser/decode'
import { FiferParseError, looksLikeFifer, parseFifer } from './parser/fifer'
import { AsupParseError, parseAsup } from './parser/parseAsup'

export const countSystems = (r: IngestResult): number => r.systems.length + r.fifer.length

export function ingestAsups(files: { name: string; bytes: Uint8Array }[]): IngestResult {
  const failedFiles: FailedFile[] = []
  const bySerial = new Map<string, Map<number, AsupSnapshot>>()
  const fiferBySerial = new Map<string, FiferExport>()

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
        const group = bySerial.get(snap.identity.serial) ?? new Map<number, AsupSnapshot>()
        if (!group.has(snap.identity.generatedEpoch)) group.set(snap.identity.generatedEpoch, snap)
        bySerial.set(snap.identity.serial, group)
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

  const systems = [...bySerial].flatMap(([serial, g]) => {
    const snapshots = [...g.values()].sort(
      (a, b) => a.identity.generatedEpoch - b.identity.generatedEpoch,
    )
    const latest = snapshots.at(-1)
    return latest ? [{ serial, snapshots, latest }] : []
  })
  systems.sort((a, b) => a.latest.identity.hostname.localeCompare(b.latest.identity.hostname))
  const fifer = [...fiferBySerial.values()].sort((a, b) =>
    a.identity.hostname.localeCompare(b.identity.hostname),
  )
  return { systems, fifer, failedFiles }
}
