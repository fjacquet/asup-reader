import { countSystems } from '@engines/ingest'
import { useState } from 'react'
import { toast } from 'sonner'
import { createT } from '@/i18n'
import { useAsupStore } from '@/store/asupStore'

export function useIngest(): { busy: boolean; ingest(files: File[]): Promise<void> } {
  const [busy, setBusy] = useState(false)
  return {
    busy,
    async ingest(files) {
      setBusy(true)
      const t = createT(useAsupStore.getState().lang)
      try {
        const inputs = await Promise.all(
          files.map(async (f) => ({ name: f.name, bytes: new Uint8Array(await f.arrayBuffer()) })),
        )
        const result = useAsupStore.getState().addFiles(inputs)
        if (countSystems(result) === 0) toast.error(t('ui.toast.noSystems'))
        if (result.failedFiles.length > 0)
          toast.warning(t('ui.toast.failed', { count: result.failedFiles.length }))
      } catch (e) {
        toast.error(t('ui.error.title'), {
          description: e instanceof Error ? e.message : String(e),
        })
      } finally {
        setBusy(false)
      }
    },
  }
}
