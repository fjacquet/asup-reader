import { strFromU8, unzipSync } from 'fflate'
import * as XLSX from 'xlsx'
import { z } from 'zod'
import type { AsupIdentity } from '@/types/asup'
import type { FiferExport, Sheets } from '@/types/fifer'

export class FiferParseError extends Error {
  reason: 'no-identity' | 'unreadable'
  constructor(reason: 'no-identity' | 'unreadable', message: string) {
    super(message)
    this.name = 'FiferParseError'
    this.reason = reason
  }
}

export function looksLikeFifer(bytes: Uint8Array): boolean {
  try {
    const entries = unzipSync(bytes, { filter: (f) => f.name === 'xl/workbook.xml' })
    const xml = entries['xl/workbook.xml']
    if (!xml) return false
    const names = strFromU8(xml)
    return names.includes('name="System Detail"') && names.includes('name="Concerns"')
  } catch {
    return false
  }
}

/** Excel serial date to YYYY-MM-DD (epoch 1899-12-30, UTC). */
export function excelDate(serial: number): string {
  return new Date(Date.UTC(1899, 11, 30) + serial * 86_400_000).toISOString().slice(0, 10)
}

/** The export's `(TB)` columns are decimal TB. */
export const tbToGiB = (tb: number): number => (tb * 1e12) / 2 ** 30

export function num(s: string | undefined): number | undefined {
  if (s === undefined || s.trim() === '') return undefined
  const n = Number(s)
  return Number.isFinite(n) ? n : undefined
}

export function fiferKv(exp: FiferExport, sheet: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [k, v] of exp.sheets[sheet]?.slice(1) ?? []) if (k !== undefined) out[k] = v ?? ''
  return out
}

export function fiferRows(exp: FiferExport, sheet: string): Record<string, string>[] {
  const [head = [], ...rows] = exp.sheets[sheet] ?? []
  return rows.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ''])))
}

const nonEmpty = z.string().trim().min(1)
const identitySchema = z.object({
  serial: nonEmpty,
  model: nonEmpty,
  ddosVersion: nonEmpty,
  hostname: nonEmpty,
  generatedOn: nonEmpty.refine((s) => !Number.isNaN(Date.parse(s.replace(' ', 'T')))),
})

export function parseFifer(fileName: string, bytes: Uint8Array): FiferExport {
  let sheets: Sheets
  try {
    // SheetJS parses any text as CSV, so insist on the zip magic bytes.
    if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw new Error('not an xlsx file')
    const wb = XLSX.read(bytes, { type: 'array' })
    if (wb.SheetNames.length === 0) throw new Error('empty workbook')
    sheets = Object.fromEntries(
      wb.SheetNames.map((name) => [
        name,
        XLSX.utils
          .sheet_to_json<unknown[]>(wb.Sheets[name] as XLSX.WorkSheet, {
            header: 1,
            raw: true,
            defval: '',
          })
          .map((row) => row.map(String)),
      ]),
    )
  } catch (e) {
    throw new FiferParseError('unreadable', e instanceof Error ? e.message : String(e))
  }

  const exp = { fileName, sheets } as FiferExport
  const kv = fiferKv(exp, 'System Detail')
  const opt = (v: string | undefined) => (v && v.toUpperCase() !== 'N/A' ? v : undefined)
  const raw = {
    serial: kv['System Serial Number'],
    model: kv['System Model Number'],
    ddosVersion: kv['System Version'],
    hostname: kv.Hostname,
    generatedOn: kv['Report Generation Time'],
  }
  const parsed = identitySchema.safeParse(raw)
  if (!parsed.success) throw new FiferParseError('no-identity', parsed.error.message)
  const p = parsed.data
  const identity: AsupIdentity = {
    ...p,
    haEnabled: kv['HA Enabled']?.toLowerCase() === 'true',
    generatedEpoch: Math.floor(new Date(p.generatedOn.replace(' ', 'T')).getTime() / 1000),
  }
  const chassisSerial = opt(kv['Chassis Serial Number'])
  const serviceTag = opt(kv['Service Tag'])
  const timeZone = opt(kv['Time Zone'])
  if (chassisSerial) identity.chassisSerial = chassisSerial
  if (serviceTag) identity.serviceTag = serviceTag
  if (timeZone) identity.timeZone = timeZone
  return { fileName, identity, sheets }
}
