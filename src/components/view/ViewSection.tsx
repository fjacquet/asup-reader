import type { View } from '@engines/views/types'
import { Chart } from './Chart'
import { DataTable } from './DataTable'
import { Tile } from './Tile'
import { TONE_VAR } from './tone'

export function ViewSection({ view }: { view: View }) {
  const annex = view.kind === 'annex'
  const body = (
    <div className="mt-3 space-y-4">
      {view.subtitle && <p className="text-sub">{view.subtitle}</p>}
      {view.tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {view.tiles.map((t, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: labels may repeat
            <Tile key={i} tile={t} />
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
      {view.tables.map((t, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tables have no identity
        <DataTable key={i} table={t} />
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
      className="break-inside-avoid scroll-mt-4 rounded-xl bg-white p-5 shadow-sm"
    >
      <details open={!annex}>
        <summary className="cursor-pointer">
          {annex ? (
            <span className="text-lg font-semibold text-primary">{view.title}</span>
          ) : (
            <h2 className="inline text-xl font-bold text-primary">{view.title}</h2>
          )}
        </summary>
        {body}
      </details>
    </section>
  )
}
