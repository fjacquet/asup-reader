import { detailView, na } from './helpers'
import type { ViewBuilder } from './types'

export const ddboostView: ViewBuilder = (sys, { t, fmt }, i) => {
  const v = detailView(sys, i, 'ddboost', undefined, t('storage.ddboost.title'))
  const d = sys.analysis.facts.ddboost
  if (!d) return { ...v, text: [t('storage.ddboost.none')] }
  const col = (k: string) => t(`storage.ddboost.col.${k}`)
  const status =
    d.enabled === undefined
      ? { value: t('common.notAvailable'), tone: 'unknown' as const }
      : d.enabled
        ? { value: t('storage.ddboost.state.enabled'), tone: 'ok' as const }
        : { value: t('storage.ddboost.state.disabled'), tone: 'unknown' as const }
  const table = (key: string, headers: string[], rows: string[][]) =>
    rows.length > 0 ? [{ title: t(`storage.ddboost.table.${key}`), headers, rows }] : []
  return {
    ...v,
    tiles: [
      { label: t('storage.ddboost.tile.status'), ...status },
      {
        label: t('storage.ddboost.tile.units'),
        value: String(d.storageUnits.length),
        tone: 'primary',
      },
      {
        label: t('storage.ddboost.tile.clients'),
        value: String(d.clients.length),
        tone: 'primary',
      },
      {
        label: t('storage.ddboost.tile.groups'),
        value: String(d.ifgroups.length),
        tone: 'primary',
      },
    ],
    facts:
      d.maxConnections === undefined
        ? []
        : [{ label: t('storage.ddboost.maxConnections'), value: String(d.maxConnections) }],
    tables: [
      ...table(
        'units',
        ['name', 'preComp', 'status', 'user'].map(col),
        d.storageUnits.map((u) => [
          u.name,
          u.preCompGiB === undefined ? t('common.notAvailable') : fmt.gib(u.preCompGiB),
          na(t, u.status),
          na(t, u.user),
        ]),
      ),
      ...table(
        'groups',
        ['name', 'status', 'interfaces', 'clients', 'replication'].map(col),
        d.ifgroups.map((g) => [
          g.name,
          na(t, g.status),
          na(t, g.interfaces),
          na(t, g.clients),
          na(t, g.replication),
        ]),
      ),
      ...table(
        'clients',
        ['name', 'idle', 'cpus', 'memory', 'plugin'].map(col),
        d.clients.map((c) => [
          c.name,
          na(t, c.idle),
          na(t, c.cpus),
          c.memoryMiB === undefined ? t('common.notAvailable') : fmt.gib(c.memoryMiB / 1024),
          na(t, c.plugin),
        ]),
      ),
      ...table(
        'options',
        ['option', 'value'].map(col),
        d.options.map((o) => [o.name, o.value]),
      ),
    ],
  }
}
