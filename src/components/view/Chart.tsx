import type { Chart as ChartModel, Series, Tone } from '@engines/views/types'
import type { ReactNode } from 'react'
import { TONE_VAR } from './tone'

const W = 400
const H = 240
const polar = (cx: number, cy: number, r: number, a: number) =>
  `${cx + r * Math.sin(a)} ${cy - r * Math.cos(a)}`

/** Ring segment between angles a0..a1 (radians, clockwise from 12 o'clock). */
const arcPath = (cx: number, cy: number, r0: number, r1: number, a0: number, a1: number) => {
  const big = a1 - a0 > Math.PI ? 1 : 0
  return `M ${polar(cx, cy, r1, a0)} A ${r1} ${r1} 0 ${big} 1 ${polar(cx, cy, r1, a1)} L ${polar(cx, cy, r0, a1)} A ${r0} ${r0} 0 ${big} 0 ${polar(cx, cy, r0, a0)} Z`
}

/** Maps 0..max onto 0..length; a zero max gives 0. */
const scale = (v: number, max: number, length: number) => (max > 0 ? (v / max) * length : 0)

const maxOf = (series: Series[]) => Math.max(0, ...series.flatMap((s) => s.values))
const MAX_LABEL = 18
const trim = (t: string) => (t.length > MAX_LABEL ? `${t.slice(0, MAX_LABEL - 1)}…` : t)
const fmt = (n: number) => String(Math.round(n * 100) / 100)

function Doughnut({ chart }: { chart: Extract<ChartModel, { kind: 'doughnut' }> }) {
  const total = chart.slices.reduce((a, s) => a + s.value, 0)
  const full = 2 * Math.PI - 1e-4 // a 360 degree arc collapses to nothing
  const paths = chart.slices.reduce<{ end: number; items: { d: string; tone: Tone }[] }>(
    (acc, s) => {
      const end = acc.end + scale(s.value, total, full)
      return {
        end,
        items: [...acc.items, { d: arcPath(200, 120, 60, 110, acc.end, end), tone: s.tone }],
      }
    },
    { end: 0, items: [] },
  )
  return (
    <>
      {paths.items.map((p, i) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: slices have no identity
        <path key={i} d={p.d} style={{ fill: TONE_VAR[p.tone] }} />
      ))}
    </>
  )
}

function Bars({ chart }: { chart: Extract<ChartModel, { kind: 'bar' }> }) {
  const { horizontal, categories, series } = chart
  const max = maxOf(series)
  const n = Math.max(categories.length, 1)
  const [x0, y0, x1, y1] = horizontal ? [120, 10, W - 50, H - 10] : [10, 10, W - 10, H - 30]
  const band = (horizontal ? y1 - y0 : x1 - x0) / n
  const bar = (band * 0.7) / Math.max(series.length, 1)
  const len = horizontal ? x1 - x0 : y1 - y0
  return (
    <>
      {categories.map((cat, i) => {
        const start = (horizontal ? y0 : x0) + i * band + band * 0.15
        const mid = (horizontal ? y0 : x0) + i * band + band / 2
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: categories may repeat
          <g key={i}>
            {horizontal ? (
              <text x={x0 - 6} y={mid} textAnchor="end" dominantBaseline="middle" fontSize="11">
                <title>{cat}</title>
                {trim(cat)}
              </text>
            ) : (
              <text x={mid} y={H - 12} textAnchor="middle" fontSize="11">
                <title>{cat}</title>
                {trim(cat)}
              </text>
            )}
            {series.map((s, k) => {
              const v = s.values[i] ?? 0
              const l = scale(v, max, len)
              const fill = TONE_VAR[s.tones?.[i] ?? s.tone]
              const off = start + k * bar
              return horizontal ? (
                // biome-ignore lint/suspicious/noArrayIndexKey: series names may repeat
                <g key={k}>
                  <rect x={x0} y={off} width={l} height={bar} rx="2" style={{ fill }} />
                  <text x={x0 + l + 4} y={off + bar / 2} dominantBaseline="middle" fontSize="11">
                    {fmt(v)}
                  </text>
                </g>
              ) : (
                // biome-ignore lint/suspicious/noArrayIndexKey: series names may repeat
                <g key={k}>
                  <rect x={off} y={y1 - l} width={bar} height={l} rx="2" style={{ fill }} />
                  <text x={off + bar / 2} y={y1 - l - 3} textAnchor="middle" fontSize="11">
                    {fmt(v)}
                  </text>
                </g>
              )
            })}
          </g>
        )
      })}
    </>
  )
}

function Lines({ chart }: { chart: Extract<ChartModel, { kind: 'line' }> }) {
  const { categories, series } = chart
  const max = maxOf(series)
  const [x0, y0, x1, y1] = [40, 10, W - 10, H - 30]
  const n = categories.length
  const x = (i: number) => (n > 1 ? x0 + (i / (n - 1)) * (x1 - x0) : (x0 + x1) / 2)
  const step = Math.ceil(n / 12)
  return (
    <>
      <line x1={x0} y1={y1} x2={x1} y2={y1} style={{ stroke: TONE_VAR.muted }} />
      <line x1={x0} y1={y0} x2={x0} y2={y1} style={{ stroke: TONE_VAR.muted }} />
      <text x={x0 - 4} y={y0 + 4} textAnchor="end" fontSize="10">
        {fmt(max)}
      </text>
      <text x={x0 - 4} y={y1} textAnchor="end" fontSize="10">
        0
      </text>
      {categories.map(
        (c, i) =>
          i % step === 0 && (
            // biome-ignore lint/suspicious/noArrayIndexKey: categories may repeat
            <text key={i} x={x(i)} y={H - 14} textAnchor="middle" fontSize="10">
              {c}
            </text>
          ),
      )}
      {series.map((s, k) => {
        const pts = s.values.map((v, i) => `${x(i)},${y1 - scale(v, max, y1 - y0)}`).join(' ')
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: series names may repeat
          <g key={k}>
            {!s.dashed && s.values.length > 0 && (
              <polygon
                points={`${pts} ${x(s.values.length - 1)},${y1} ${x(0)},${y1}`}
                fillOpacity="0.2"
                style={{ fill: TONE_VAR[s.tone] }}
              />
            )}
            <polyline
              fill="none"
              strokeWidth="2"
              strokeDasharray={s.dashed ? '6 4' : undefined}
              points={pts}
              style={{ stroke: TONE_VAR[s.tone] }}
            />
          </g>
        )
      })}
    </>
  )
}

const label = (c: Exclude<ChartModel, { kind: 'lights' }>) =>
  c.kind === 'doughnut' ? c.slices.map((s) => s.label).join(', ') : (c.series[0]?.name ?? '')

const link = (href: string | undefined, child: ReactNode) =>
  href ? (
    <a href={`#${href}`} className="underline-offset-2 hover:underline">
      {child}
    </a>
  ) : (
    child
  )

function Lights({ chart }: { chart: Extract<ChartModel, { kind: 'lights' }> }) {
  return (
    <figure>
      <div
        className="grid items-center gap-x-3 gap-y-2 rounded-lg border border-track bg-card p-3 text-xs"
        style={{ gridTemplateColumns: `max-content repeat(${chart.cols.length}, 1fr)` }}
      >
        <span />
        {chart.cols.map((c, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: columns may repeat
          <span key={i} className="text-center text-xs text-sub">
            {c}
          </span>
        ))}
        {chart.rows.map((r, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows may repeat
          <div key={i} className="contents">
            <span className="font-medium">{link(r.link, r.label)}</span>
            {r.cells.map((cell, j) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: cells have no identity
              <span key={j} className="flex justify-center">
                {link(
                  cell.link ?? r.link,
                  <span className="flex flex-col items-center gap-0.5">
                    <span
                      data-disc
                      role="img"
                      aria-label={`${chart.cols[j] ?? ''}: ${cell.value}`}
                      className="inline-block size-4 rounded-full"
                      style={{ backgroundColor: TONE_VAR[cell.tone] }}
                    />
                    <span data-value className="text-xs" style={{ color: 'var(--color-text)' }}>
                      {cell.value}
                    </span>
                  </span>,
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
      {chart.legend && chart.legend.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {chart.legend.map((l, k) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: labels may repeat
            <li key={k} className="flex items-center gap-1.5">
              {l.tone && (
                <span
                  className="inline-block size-3 rounded-sm"
                  style={{ backgroundColor: TONE_VAR[l.tone] }}
                />
              )}
              {l.label}
            </li>
          ))}
        </ul>
      )}
    </figure>
  )
}

export function Chart({ chart }: { chart: ChartModel }) {
  if (chart.kind === 'lights') return <Lights chart={chart} />
  const name = label(chart)
  const total = chart.kind === 'doughnut' ? chart.slices.reduce((a, s) => a + s.value, 0) : 0
  // Colours that vary per point are explained by a key of the categories.
  const perPoint =
    chart.kind === 'bar' && chart.series.length === 1 && chart.series[0]?.tones?.length
      ? new Set(chart.series[0].tones).size > 1
        ? chart.series[0].tones
        : undefined
      : undefined
  const legend =
    chart.kind === 'doughnut'
      ? chart.slices.map((s) => ({
          name: s.label,
          tone: s.tone,
          note: chart.percent ? '%' : '',
          v: chart.percent ? scale(s.value, total, 100) : s.value,
        }))
      : perPoint
        ? chart.categories.map((name, k) => ({
            name,
            tone: perPoint[k] ?? 'muted',
            note: '',
            v: undefined,
          }))
        : chart.series.map((s) => ({ name: s.name, tone: s.tone, note: '', v: undefined }))
  return (
    <figure className="rounded-lg border border-track bg-card p-3">
      {chart.kind !== 'doughnut' && chart.axis && (
        <figcaption className="mb-1 text-xs text-sub">{chart.axis}</figcaption>
      )}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={name}
        className="mx-auto h-auto w-full max-w-[420px]"
      >
        <title>{name}</title>
        {chart.kind === 'doughnut' && <Doughnut chart={chart} />}
        {chart.kind === 'bar' && <Bars chart={chart} />}
        {chart.kind === 'line' && <Lines chart={chart} />}
      </svg>
      {(chart.kind === 'doughnut' ||
        chart.kind === 'line' ||
        chart.series.length > 1 ||
        perPoint) && (
        <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">
          {legend.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: names may repeat
            <li key={i} className="flex items-center gap-1.5">
              <span
                className="inline-block size-3 rounded-sm"
                style={{ backgroundColor: TONE_VAR[l.tone] }}
              />
              {l.name}
              {l.v !== undefined && (
                <span className="text-sub">
                  {fmt(l.v)}
                  {l.note}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </figure>
  )
}
