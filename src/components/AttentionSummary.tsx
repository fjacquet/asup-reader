import { useT } from '@/hooks/useT'
import type { DeckInput } from '@/types/deck'

const COLS = ['system', 'level', 'rule', 'subject', 'value']

export function AttentionSummary({ deck }: { deck: DeckInput }) {
  const t = useT()
  const rows = deck.systems
    .flatMap(({ history, analysis }) =>
      analysis.findings.map((f) => ({ host: history.latest.identity.hostname, f })),
    )
    .sort((a, b) => Number(b.f.level === 'red') - Number(a.f.level === 'red'))
  return (
    <section className="flex flex-col gap-3">
      <h2>{t('ui.attention.title')}</h2>
      {rows.length === 0 ? (
        <p className="text-grey">{t('ui.attention.none')}</p>
      ) : (
        <div className="max-h-96 overflow-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="text-grey">
                {COLS.map((c) => (
                  <th key={c} className="px-2 py-1">
                    {t(`ui.attention.col.${c}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(({ host, f }, i) => (
                // biome-ignore lint/suspicious/noArrayIndexKey: static list, never reordered
                <tr key={i} className="border-t border-light">
                  <td className="px-2 py-1">{host}</td>
                  <td className="px-2 py-1">
                    <span
                      data-level={f.level}
                      className={`rounded px-2 py-0.5 text-xs ${f.level === 'red' ? 'bg-red text-white' : 'bg-orange text-navy'}`}
                    >
                      {t(`health.level.${f.level}`)}
                    </span>
                  </td>
                  <td className="px-2 py-1">{t(`rules.${f.ruleId}.label`)}</td>
                  <td className="px-2 py-1">{f.subject}</td>
                  <td className="px-2 py-1">{f.value}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
