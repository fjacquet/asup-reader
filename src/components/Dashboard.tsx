import { buildViews } from '@engines/views/build'
import { groupSystem } from '@engines/views/groups'
import { useEffect, useMemo, useRef } from 'react'
import { useT } from '@/hooks/useT'
import { useAsupStore } from '@/store/asupStore'
import { ExportPanel } from './ExportPanel'
import { ViewSection } from './view/ViewSection'

const foldAll = (root: HTMLElement | null, open: boolean) => {
  for (const d of root?.querySelectorAll('details') ?? []) d.open = open
}

export function Dashboard() {
  const t = useT()
  const deck = useAsupStore((s) => s.deck)
  const views = useMemo(() => (deck ? buildViews(deck, t) : []), [deck, t])
  const main = useRef<HTMLDivElement>(null)
  const setAll = (open: boolean) => foldAll(main.current, open)
  // A jump to a folded section opens it; printing opens everything.
  useEffect(() => {
    const reveal = () => {
      const el = document.getElementById(window.location.hash.slice(1))
      const d = el?.querySelector(':scope > details')
      if (d) (d as HTMLDetailsElement).open = true
      // Open every folded group around the target too.
      for (
        let a = el?.parentElement?.closest('details');
        a;
        a = a.parentElement?.closest('details')
      )
        a.open = true
    }
    const printAll = () => foldAll(main.current, true)
    window.addEventListener('hashchange', reveal)
    window.addEventListener('beforeprint', printAll)
    return () => {
      window.removeEventListener('hashchange', reveal)
      window.removeEventListener('beforeprint', printAll)
    }
  }, [])
  if (!deck) return null
  const link = 'text-primary hover:underline'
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
          <div key={s.history.latest.identity.serial} className="flex flex-col gap-1">
            <a href={`#s${i}-head`} className={`${link} font-semibold`}>
              {s.history.latest.identity.hostname}
            </a>
            {groupSystem(views, i).map((g) => (
              <a key={g.group} href={`#s${i}-g-${g.group}`} className={`${link} pl-3`}>
                {t(`ui.nav.groups.${g.group}`)}
              </a>
            ))}
          </div>
        ))}
        <div className="mt-2 flex flex-col gap-1 border-t border-track pt-2">
          <button type="button" className={`${link} text-left`} onClick={() => setAll(true)}>
            {t('ui.nav.expandAll')}
          </button>
          <button type="button" className={`${link} text-left`} onClick={() => setAll(false)}>
            {t('ui.nav.collapseAll')}
          </button>
        </div>
      </nav>
      <div ref={main} className="flex min-w-0 flex-1 flex-col gap-6">
        {views
          .filter((v) => ['title', 'fleet', 'fleetAttention'].includes(v.kind))
          .map((v) => (
            <ViewSection key={v.id} view={v} />
          ))}
        {deck.systems.map((s, i) => {
          const id = s.history.latest.identity
          return (
            <div key={id.serial} className="flex flex-col gap-6">
              <header
                id={`s${i}-head`}
                className="scroll-mt-4 rounded-xl bg-primary p-5 text-on-primary"
              >
                <h2 className="text-2xl font-bold">{id.hostname}</h2>
                <p className="text-sm opacity-90">
                  {`${id.model} · ${id.serial} · DDOS ${id.ddosVersion} · ${id.generatedOn}`}
                </p>
              </header>
              {groupSystem(views, i).map((g) => (
                <div key={g.group} id={`s${i}-g-${g.group}`} className="scroll-mt-4">
                  <details open>
                    <summary className="mb-3 cursor-pointer text-lg font-semibold text-primary">
                      {t(`ui.nav.groups.${g.group}`)}
                    </summary>
                    <div className="flex flex-col gap-6">
                      {g.views.map((v) => (
                        <ViewSection
                          key={v.id}
                          view={v}
                          heading={`${t(`ui.nav.groups.${g.group}`)} · ${t(`ui.views.label.${v.kind}`)}`}
                        />
                      ))}
                    </div>
                  </details>
                </div>
              ))}
            </div>
          )
        })}
        {views
          .filter((v) => v.kind === 'annex')
          .map((v) => (
            <ViewSection key={v.id} view={v} />
          ))}
        <div className="print:hidden">
          <ExportPanel />
        </div>
      </div>
    </div>
  )
}
