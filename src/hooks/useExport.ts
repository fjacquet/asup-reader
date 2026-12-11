import { buildDeck } from '@engines/export/pptx/build'
import { buildWorkbook } from '@engines/export/xlsx/build'
import { useState } from 'react'
import { toast } from 'sonner'
import { createT } from '@/i18n'
import { useAsupStore } from '@/store/asupStore'
import { exportFileName, triggerDownload } from '@/utils/download'

const PPTX = 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

export function useExport(): { busy: boolean; exportPptx(): Promise<void>; exportXlsx(): void } {
  const [busy, setBusy] = useState(false)
  const fail = (e: unknown) =>
    toast.error(createT(useAsupStore.getState().lang)('ui.error.title'), {
      description: e instanceof Error ? e.message : String(e),
    })

  return {
    busy,
    async exportPptx() {
      const deck = useAsupStore.getState().deck
      if (!deck) return
      setBusy(true)
      try {
        const data = await buildDeck(deck, createT(deck.lang))
        triggerDownload(data, exportFileName(deck.customer, new Date(), 'pptx'), PPTX)
      } catch (e) {
        fail(e)
      } finally {
        setBusy(false)
      }
    },
    exportXlsx() {
      const deck = useAsupStore.getState().deck
      if (!deck) return
      try {
        const data = buildWorkbook(deck, createT(deck.lang))
        triggerDownload(data, exportFileName(deck.customer, new Date(), 'xlsx'), XLSX)
      } catch (e) {
        fail(e)
      }
    },
  }
}
