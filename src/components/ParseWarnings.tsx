import { useT } from '@/hooks/useT'
import type { DeckInput } from '@/types/deck'

export function ParseWarnings({ deck }: { deck: DeckInput }) {
  const t = useT()
  const lines = [
    ...deck.failedFiles.map((f) => `${f.file}: ${t(`ui.failedReason.${f.reason}`)}`),
    ...deck.systems
      .filter(({ history }) => history.latest.warnings.length > 0)
      .map(({ history }) =>
        t('ui.warnings.parse', {
          host: history.latest.identity.hostname,
          count: history.latest.warnings.length,
        }),
      ),
  ]
  return (
    <section className="flex flex-col gap-3">
      <h2>{t('ui.warnings.title')}</h2>
      {lines.length === 0 ? (
        <p className="text-grey">{t('ui.warnings.none')}</p>
      ) : (
        <ul className="list-disc pl-5 text-sm">
          {lines.map((l, i) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: static list, lines may repeat
            <li key={`${i}-${l}`}>{l}</li>
          ))}
        </ul>
      )}
    </section>
  )
}
