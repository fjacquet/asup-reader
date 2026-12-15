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
  const link = 'text-text hover:text-primary hover:underline'
  return (
    <div className="flex gap-4 text-xs">
      <nav
        aria-label={t('ui.nav.title')}
        className="sticky top-4 flex h-fit max-h-[calc(100vh-2rem)] w-44 overflow-y-auto shrink-0 flex-col gap-1.5 text-xs print:hidden"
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
              <div key={g.group} className="flex flex-col gap-0.5">
                <a
                  href={`#s${i}-g-${g.group}`}
                  className="mt-1 text-[10px] font-semibold uppercase tracking-wide text-sub hover:text-primary"
                >
                  {t(`ui.nav.groups.${g.group}`)}
                </a>
                {g.views.map((v) => (
                  <a key={v.id} href={`#${v.id}`} className={`${link} pl-2`}>
                    {t(`ui.views.label.${v.kind}`)}
                  </a>
                ))}
              </div>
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
      <div ref={main} className="flex min-w-0 flex-1 flex-col gap-3">
        {views
          .filter((v) => ['title', 'fleet', 'fleetAttention'].includes(v.kind))
          .map((v) => (
            <ViewSection key={v.id} view={v} />
          ))}
        {deck.systems.map((s, i) => {
          const id = s.history.latest.identity
          return (
            <div key={id.serial} className="flex flex-col gap-3">
              <header
                id={`s${i}-head`}
                className="scroll-mt-4 rounded-lg bg-primary px-5 py-3 text-on-primary"
              >
                <dl className="flex flex-wrap gap-x-8 gap-y-1">
                  {(
                    [
                      ['hostname', id.hostname],
                      ['model', id.model],
                      ['serial', id.serial],
                      ['ddos', id.ddosVersion],
                      ['generated', id.generatedOn],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-[10px] uppercase tracking-wide opacity-75">
                        {t(`ui.head.${k}`)}
                      </dt>
                      <dd className="text-[13px] font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
              </header>
              {groupSystem(views, i).map((g) => (
                <div key={g.group} id={`s${i}-g-${g.group}`} className="scroll-mt-4">
                  <details open>
                    <summary className="mb-2 cursor-pointer text-[10.5px] font-semibold uppercase tracking-wide text-sub">
                      {t(`ui.nav.groups.${g.group}`)}
                    </summary>
                    <div className="flex flex-col gap-3">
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
