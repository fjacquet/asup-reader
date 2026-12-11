import type { AsupSnapshot, ParseWarning } from '@/types/asup'
import { identitySchema } from './schemas'
import { splitAsup } from './splitSections'

export class AsupParseError extends Error {
  reason: 'not-asup' | 'no-identity'
  constructor(reason: 'not-asup' | 'no-identity', message: string) {
    super(message)
    this.name = 'AsupParseError'
    this.reason = reason
  }
}

export function parseAsup(fileName: string, text: string): AsupSnapshot {
  const { preambleLines, sections } = splitAsup(text)
  const preamble: Record<string, string> = {}
  for (const line of preambleLines) {
    const m = /^([^:\s][^:]*):\s*(.*)$/.exec(line)
    if (m?.[1] !== undefined) preamble[m[1]] = (m[2] ?? '').trim()
  }
  const general = sections.find((s) => s.name === 'GENERAL INFO')
  if (preamble['Telemetry-Type'] !== 'autosupport' && !general) {
    throw new AsupParseError('not-asup', 'Not an ASUP file')
  }

  const kv: Record<string, string> = {}
  for (const line of general?.lines ?? []) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line)
    if (m?.[1] !== undefined) kv[m[1]] = (m[2] ?? '').trim()
  }
  const opt = (v: string | undefined) => (v ? v : undefined)

  const parsed = identitySchema.safeParse({
    serial: kv.SYSTEM_SERIALNO || preamble['Telemetry-Serial'],
    chassisSerial: opt(kv.CHASSIS_SERIALNO),
    serviceTag: opt(kv.DELL_SERVICETAG),
    model: kv.MODEL_NO,
    ddosVersion: kv.VERSION?.replace(/^DD OS /, ''),
    hostname: kv.HOSTNAME,
    timeZone: opt(kv.TIME_ZONE),
    generatedEpoch: kv.GENERATED_EPOCH_TIME ? Number(kv.GENERATED_EPOCH_TIME) : undefined,
    generatedOn: kv.GENERATED_ON,
    haEnabled: kv.HA_ENABLED === 'true',
    uptime: opt(kv.UPTIME),
  })
  if (!parsed.success) throw new AsupParseError('no-identity', parsed.error.message)

  const warnings: ParseWarning[] = []
  // Genuine ASUPs end with a final [EOF] line; its absence means the file was cut.
  const lastLine = text.trimEnd().split(/\r?\n/).at(-1)?.trim()
  if (preamble['Telemetry-Truncated'] === 'true' || lastLine !== '[EOF]')
    warnings.push({ message: 'truncated' })
  if (parsed.data.haEnabled) warnings.push({ message: 'ha-enabled-unsupported' })
  return { fileName, preamble, identity: parsed.data, sections, warnings }
}
