import type { View } from '@engines/views/types'
import { useT } from '@/hooks/useT'
import { Chart } from './Chart'
import { DataTable } from './DataTable'
import { Tile } from './Tile'
import { TONE_VAR } from './tone'

export function ViewSection({ view, heading }: { view: View; heading?: string }) {
  const t = useT()
  const annex = view.kind === 'annex'
  const tablesOpen = view.tiles.length === 0 && view.charts.length === 0
  const body = (
    <div className="mt-3 space-y-4">
      {heading && <p className="text-sub">{view.title}</p>}
      {view.subtitle && <p className="text-sub">{view.subtitle}</p>}
      {view.tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {view.tiles.map((tile, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: labels may repeat
            <Tile key={i} tile={tile} />
          ))}
        </div>
      )}
      {view.charts.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {view.charts.map((c, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: charts have no identity
            <Chart key={i} chart={c} />
          ))}
        </div>
      )}
      {view.facts.length > 0 && (
        <dl className="grid grid-cols-[max-content_1fr] gap-x-6 gap-y-1 text-sm">
          {view.facts.map((f) => (
            <div key={f.label} className="contents">
              <dt className="text-sub">{f.label}</dt>
              <dd className="font-medium" style={f.tone ? { color: TONE_VAR[f.tone] } : undefined}>
                {f.value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {view.tables.map((tb, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tables have no identity
        <details key={i} open={tablesOpen}>
          <summary className="cursor-pointer text-sm font-semibold">
            {`${tb.title ?? view.title} — ${t('ui.table.rows', { count: tb.rows.length })}`}
          </summary>
          <DataTable table={tb} viewTitle={view.title} />
        </details>
      ))}
      {view.text.map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs may repeat
        <p key={i}>{p}</p>
      ))}
      {view.notes.map((n, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: notes may repeat
        <p key={i} className="text-sm italic text-sub">
          {n}
        </p>
      ))}
    </div>
  )
  return (
    <section
      id={view.id}
      className="break-inside-avoid scroll-mt-4 rounded-xl bg-card p-5 shadow-sm"
    >
      <details open={!annex}>
        <summary className="cursor-pointer">
          {annex ? (
            <span className="text-lg font-semibold text-primary">{view.title}</span>
          ) : (
            <h2 className="inline text-xl font-bold text-primary">{heading ?? view.title}</h2>
          )}
        </summary>
        {body}
      </details>
    </section>
  )
}
