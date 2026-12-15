import type { View } from '@engines/views/types'
import { useT } from '@/hooks/useT'
import { Chart } from './Chart'
import { DataTable } from './DataTable'
import { Tile } from './Tile'
import { TONE_VAR } from './tone'

/** A table this short is shown open even next to tiles or charts. */
const SHORT_TABLE = 12

export function ViewSection({ view, heading }: { view: View; heading?: string }) {
  const t = useT()
  const annex = view.kind === 'annex'
  const alone = view.tiles.length === 0 && view.charts.length === 0
  const verdicts = [...view.tiles, ...view.facts].map((x) => x.tone)
  const status = verdicts.includes('red')
    ? 'red'
    : verdicts.includes('orange')
      ? 'orange'
      : undefined
  const paragraphs = view.text.map((p, i) => (
    // biome-ignore lint/suspicious/noArrayIndexKey: paragraphs may repeat
    <p key={i}>{p}</p>
  ))
  const body = (
    <div className="space-y-3 rounded-b-lg bg-surface p-3 text-xs">
      {heading && <p className="text-sub">{view.title}</p>}
      {view.subtitle && <p className="text-sub">{view.subtitle}</p>}
      {view.tiles.length > 0 && (
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {view.tiles.map((tile, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: labels may repeat
            <Tile key={i} tile={tile} />
          ))}
        </div>
      )}
      {(view.charts.length > 0 || view.facts.length > 0) && (
        <div className="flex flex-wrap items-start gap-3">
          {view.charts.map((c, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: charts have no identity
            <div key={i} className={c.kind === 'lights' ? 'max-w-full' : 'w-full md:w-[400px]'}>
              <Chart chart={c} />
            </div>
          ))}
          {view.facts.length > 0 && (
            <dl className="grid min-w-[280px] flex-1 grid-cols-[max-content_1fr] gap-x-6 gap-y-0.5 rounded-lg border border-track bg-card px-3.5 py-3 text-[11.5px]">
              {view.facts.map((f) => (
                <div key={f.label} className="contents">
                  <dt className="text-sub">{f.label}</dt>
                  <dd
                    className="font-medium"
                    style={f.tone ? { color: TONE_VAR[f.tone] } : undefined}
                  >
                    {f.value}
                  </dd>
                </div>
              ))}
            </dl>
          )}
          {view.charts.length > 0 && view.text.length > 0 && (
            <div className="min-w-[280px] flex-1 space-y-1.5">{paragraphs}</div>
          )}
        </div>
      )}
      {view.tables.map((tb, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: tables have no identity
        <details key={i} open={alone || tb.rows.length <= SHORT_TABLE}>
          <summary className="cursor-pointer text-xs font-semibold">
            {`${tb.title ?? view.title} — ${t('ui.table.rows', { count: tb.rows.length })}`}
          </summary>
          <DataTable table={tb} viewTitle={view.title} />
        </details>
      ))}
      {view.charts.length === 0 && paragraphs}
      {view.notes.map((n, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: notes may repeat
        <p key={i} className="text-xs italic text-sub">
          {n}
        </p>
      ))}
    </div>
  )
  return (
    <section
      id={view.id}
      data-status={status}
      style={status ? { borderLeft: `4px solid ${TONE_VAR[status]}` } : undefined}
      className="break-inside-avoid scroll-mt-4 rounded-lg border border-track bg-card"
    >
      <details open={!annex}>
        <summary className="cursor-pointer border-b border-track px-4 py-2">
          {annex ? (
            <span className="text-[13px] font-semibold text-text">{view.title}</span>
          ) : (
            <h2 className="inline text-[13px] font-semibold text-text">{heading ?? view.title}</h2>
          )}
        </summary>
        {body}
      </details>
    </section>
  )
}
