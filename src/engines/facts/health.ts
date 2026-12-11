import type { AsupSnapshot } from '@/types/asup'
import type { Alert, DiskStates, Nvram, Stability } from '@/types/facts'
import { findSection, findSubsection, firstTable, num } from './lookup'

export function extractAlerts(snap: AsupSnapshot, which: 'current' | 'history'): Alert[] {
  const table = firstTable(
    findSubsection(snap, which === 'current' ? 'Current Alerts' : 'Alerts History'),
  )
  if (!table) return []
  const col = (name: string) => table.columns.indexOf(name)
  const alerts: Alert[] = []
  for (const row of table.rows) {
    const cell = (name: string) => row[col(name)]?.trim() ?? ''
    const id = cell('Id')
    if (id === '') continue
    const message = cell('Message')
    const code = /EVT-[A-Z]+-\d+/.exec(message)?.[0]
    alerts.push({
      id,
      postTime: cell('Post Time'),
      severity: cell('Severity'),
      class: cell('Class'),
      object: cell('Object'),
      message,
      ...(code !== undefined && { code }),
    })
  }
  return alerts
}

function sectionErrorLines(snap: AsupSnapshot, name: string, extra?: string): string[] {
  return (findSection(snap, name)?.lines ?? []).filter(
    (l) =>
      l.trim() !== '' &&
      !l.startsWith('GENERATED:') &&
      (extra === undefined || !l.startsWith(extra)),
  )
}

export function extractStability(snap: AsupSnapshot): Stability {
  const crash = (findSection(snap, 'CRASH INFORMATION')?.lines ?? []).join('\n')
  const grab = (re: RegExp) => num(re.exec(crash)?.[1])
  const recoveredReadErrors: Stability['recoveredReadErrors'] = []
  for (const line of findSubsection(snap, 'Disk Read Error History')?.lines ?? []) {
    const m = /\/dev\/(\S+)\s+Recovered Er:\s+total=(\d+)/.exec(line)
    const total = num(m?.[2])
    if (m?.[1] !== undefined && total !== undefined) {
      recoveredReadErrors.push({ device: m[1], total })
    }
  }
  return {
    reboots: grab(/Number of reboots:\s*(\d+)/),
    crashesLifetime: grab(/Number of DDFS crashes over lifetime:\s*(\d+)/),
    crashesSinceBoot: grab(/Number of DDFS crashes since last boot:\s*(\d+)/),
    kernelErrorLines: sectionErrorLines(snap, 'KERNEL ERRORS'),
    pciErrorLines: sectionErrorLines(
      snap,
      'PCI and MEMORY ERRORS',
      'Show the latest 20 occurrences of each kind of error',
    ),
    recoveredReadErrors,
  }
}

export function extractDiskStates(snap: AsupSnapshot): DiskStates | undefined {
  const table = firstTable(findSubsection(snap, 'Disk Status'))
  const idx = table?.columns.indexOf('Active tier') ?? -1
  if (!table || idx < 0) return undefined
  const get = (label: string) => num(table.rows.find((r) => r[0] === label)?.[idx])
  return {
    inUse: get('In Use'),
    spare: get('Spare'),
    failed: get('Failed'),
    total: get('TOTAL DISKS'),
  }
}

export function extractNvram(snap: AsupSnapshot): Nvram | undefined {
  const sub = findSubsection(snap, 'NVRAM Status')
  if (!sub) return undefined
  const errorsLine = sub.tables.flatMap((t) => t.rows).find((r) => r[1] === 'Errors')?.[2]
  const batt = sub.tables.find((t) => t.columns.includes('Battery'))
  const sIdx = batt?.columns.indexOf('Status') ?? -1
  return {
    errorsLine,
    batteryStatuses: batt?.rows.map((r) => r[sIdx] ?? '').filter((s) => s !== '') ?? [],
  }
}
