import { useExport } from '@/hooks/useExport'
import { useT } from '@/hooks/useT'
import { useAsupStore } from '@/store/asupStore'
import type { Lang } from '@/types/deck'

export function ExportPanel() {
  const t = useT()
  const { customer, lang, annex, deck, setCustomer, setLang, setAnnex } = useAsupStore()
  const { busy, exportPptx, exportXlsx } = useExport()
  const disabled = deck === null || busy
  return (
    <section className="flex flex-col gap-3">
      <h2>{t('ui.export.title')}</h2>
      <label className="flex flex-col gap-1">
        {t('ui.export.customer')}
        <input
          className="rounded border border-sub px-3 py-2"
          value={customer}
          onChange={(e) => setCustomer(e.target.value)}
        />
      </label>
      <label className="flex flex-col gap-1">
        {t('ui.export.lang')}
        <select
          className="rounded border border-sub px-3 py-2"
          value={lang}
          onChange={(e) => setLang(e.target.value as Lang)}
        >
          <option value="fr">Français</option>
          <option value="en">English</option>
        </select>
      </label>
      <label className="flex items-center gap-2">
        <input type="checkbox" checked={annex} onChange={(e) => setAnnex(e.target.checked)} />
        {t('ui.export.annex')}
      </label>
      <div className="flex gap-2">
        <button
          type="button"
          className="rounded bg-primary px-4 py-2 text-on-primary disabled:opacity-50"
          disabled={disabled}
          onClick={() => void exportPptx()}
        >
          {busy ? t('ui.export.busy') : t('ui.export.pptx')}
        </button>
        <button
          type="button"
          className="rounded bg-primary px-4 py-2 text-on-primary disabled:opacity-50"
          disabled={disabled}
          onClick={exportXlsx}
        >
          {t('ui.export.xlsx')}
        </button>
      </div>
    </section>
  )
}
