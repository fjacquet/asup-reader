import type { ViewTable } from '@engines/views/types'
import { TONE_VAR } from './tone'

export function DataTable({ table, viewTitle }: { table: ViewTable; viewTitle: string }) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a scroll container is not a <section>
    <div
      role="region"
      // biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard access to the scrollable region
      tabIndex={0}
      aria-label={table.title ?? viewTitle}
      className="rounded-lg border border-track"
      style={{ maxBlockSize: 'min(500px, 80vh)', overflow: 'auto' }}
    >
      <table className="w-full text-left text-[11.5px]">
        {table.title && <caption className="p-2 text-left font-semibold">{table.title}</caption>}
        <thead className="sticky top-0 bg-primary text-on-primary">
          <tr>
            {table.headers.map((h, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: headers may repeat
              <th key={i} scope="col" className="px-2 py-1 font-semibold">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="[&>tr:nth-child(even)]:bg-surface">
          {table.rows.map((row, i) => {
            const tone = table.tones?.[i]
            return (
              // biome-ignore lint/suspicious/noArrayIndexKey: rows have no identity
              <tr key={i}>
                {row.map((cell, j) => (
                  <td
                    // biome-ignore lint/suspicious/noArrayIndexKey: cells have no identity
                    key={j}
                    className="whitespace-pre-wrap break-words px-2 py-0.5 align-top"
                    style={j === 0 && tone ? { backgroundColor: TONE_VAR[tone] } : undefined}
                  >
                    {cell}
                  </td>
                ))}
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}
