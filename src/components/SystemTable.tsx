import { useT } from '@/hooks/useT'
import type { DeckInput } from '@/types/deck'

function localDate(epoch: number): string {
  const d = new Date(epoch * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

const COLS = ['hostname', 'model', 'ddos', 'serial', 'points', 'period', 'red', 'orange']

export function SystemTable({ deck }: { deck: DeckInput }) {
  const t = useT()
  return (
    <section className="flex flex-col gap-3">
      <h2>{t('ui.systems.title')}</h2>
      <table className="w-full text-left text-sm">
        <thead>
          <tr className="text-grey">
            {COLS.map((c) => (
              <th key={c} className="px-2 py-1">
                {t(`ui.systems.col.${c}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {deck.systems.map(({ history, analysis }) => {
            const { identity } = history.latest
            const first = history.snapshots[0]?.identity.generatedEpoch ?? identity.generatedEpoch
            const last = history.snapshots.at(-1)?.identity.generatedEpoch ?? first
            const count = (l: string) => analysis.findings.filter((f) => f.level === l).length
            return (
              <tr key={history.serial} className="border-t border-light">
                <td className="px-2 py-1">{identity.hostname}</td>
                <td className="px-2 py-1">{identity.model}</td>
                <td className="px-2 py-1">{identity.ddosVersion}</td>
                <td className="px-2 py-1">{history.serial}</td>
                <td className="px-2 py-1">{history.snapshots.length}</td>
                <td className="px-2 py-1">{`${localDate(first)} → ${localDate(last)}`}</td>
                <td className="px-2 py-1 text-red">{count('red')}</td>
                <td className="px-2 py-1 text-navy">{count('orange')}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </section>
  )
}
