import type { AsupSnapshot } from '@/types/asup'
import type { DdBoost } from '@/types/facts'
import { findSection, num } from './lookup'

/** DD Boost state from the DDBOOST INFORMATION section; undefined when the export has none. */
export function extractDdBoost(snap: AsupSnapshot): DdBoost | undefined {
  const sec = findSection(snap, 'DDBOOST INFORMATION')
  if (!sec) return undefined
  const sub = (prefix: string) => sec.subsections.find((s) => s.title.startsWith(prefix))
  const rows = (prefix: string) => sub(prefix)?.tables[0]?.rows ?? []
  const status = /DD Boost status:\s*(\w+)/i.exec(
    sub('DDBOOST Status')?.lines.join('\n') ?? '',
  )?.[1]
  const out: DdBoost = {
    options: rows('DDBOOST Option Show').flatMap(([name, value]) =>
      name && value ? [{ name, value }] : [],
    ),
    storageUnits: rows('DDBOOST Storage-Unit Show').flatMap(([name, pre, st, user]) =>
      name
        ? [{ name, ...opt('preCompGiB', num(pre)), ...opt('status', st), ...opt('user', user) }]
        : [],
    ),
    ifgroups: rows('Ifgroup Show Config').flatMap(([name, st, ifs, clients, repl]) =>
      name
        ? [
            {
              name,
              ...opt('status', st),
              ...opt('interfaces', num(ifs)),
              ...opt('clients', num(clients)),
              ...opt('replication', num(repl)),
            },
          ]
        : [],
    ),
    clients: rows('DDBOOST Connections Detailed').flatMap(([name, idle, cpus, mem, plugin]) =>
      name
        ? [
            {
              name,
              ...opt('idle', num(idle)),
              ...opt('cpus', num(cpus)),
              ...opt('memoryMiB', num(mem)),
              ...opt('plugin', plugin),
            },
          ]
        : [],
    ),
  }
  if (status) out.enabled = status.toLowerCase() === 'enabled'
  const max = /Max Client Connections:\s*(\d+)/.exec(sec.lines.join('\n'))?.[1]
  if (max) out.maxConnections = Number(max)
  return out
}

/** `{ key: value }` only when the value is defined (exactOptionalPropertyTypes-safe spread). */
const opt = <K extends string, V>(key: K, value: V | undefined) =>
  value === undefined || value === '' ? {} : ({ [key]: value } as Record<K, V>)
