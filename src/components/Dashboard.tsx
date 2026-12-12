import { buildViews } from '@engines/views/build'
import { useMemo } from 'react'
import { useT } from '@/hooks/useT'
import { useAsupStore } from '@/store/asupStore'
import { ExportPanel } from './ExportPanel'
import { ViewSection } from './view/ViewSection'

export function Dashboard() {
  const t = useT()
  const deck = useAsupStore((s) => s.deck)
  const views = useMemo(() => (deck ? buildViews(deck, t) : []), [deck, t])
  if (!deck) return null
  const link = 'text-navy hover:underline'
  return (
    <div className="flex gap-6">
      <nav
        aria-label={t('ui.nav.title')}
        className="sticky top-4 flex h-fit w-44 shrink-0 flex-col gap-2 text-sm print:hidden"
      >
        {views.some((v) => v.id === 'fleet') && (
          <a href="#fleet" className={link}>
            {t('fleet.overviewTitle')}
          </a>
        )}
        {deck.systems.map((s, i) => (
          <a key={s.history.latest.identity.hostname} href={`#s${i}-summary`} className={link}>
            {s.history.latest.identity.hostname}
          </a>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col gap-6">
        {views.map((v) => (
          <ViewSection key={v.id} view={v} />
        ))}
        <div className="print:hidden">
          <ExportPanel />
        </div>
      </div>
    </div>
  )
}
