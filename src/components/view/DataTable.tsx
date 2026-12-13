import type { ViewTable } from '@engines/views/types'
import { TONE_VAR } from './tone'

export function DataTable({ table }: { table: ViewTable }) {
  return (
    <div className="overflow-x-auto rounded-lg border border-track">
      <table className="w-full text-left text-sm">
        {table.title && <caption className="p-2 text-left font-semibold">{table.title}</caption>}
        <thead className="bg-primary text-white">
          <tr>
            {table.headers.map((h, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: headers may repeat
              <th key={i} scope="col" className="px-3 py-2 font-semibold">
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
                    className="whitespace-pre-wrap break-words px-3 py-1.5 align-top"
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
