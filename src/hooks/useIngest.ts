import { countSystems } from '@engines/ingest'
import type { ByteSource } from '@engines/zip'
import { useState } from 'react'
import { toast } from 'sonner'
import { createT } from '@/i18n'
import { useAsupStore } from '@/store/asupStore'
import type { IngestResult } from '@/types/asup'

/** A File read on demand, slice by slice: its bytes are never all in memory at once. */
const fileSource = (f: File): ByteSource => ({
  size: f.size,
  read: async (offset, length) =>
    new Uint8Array(await f.slice(offset, offset + length).arrayBuffer()),
})

export function useIngest(): { busy: boolean; ingest(files: File[]): Promise<void> } {
  const [busy, setBusy] = useState(false)
  return {
    busy,
    async ingest(files) {
      setBusy(true)
      const t = createT(useAsupStore.getState().lang)
      try {
        // Each file is read on demand: a big zip is digested entry by entry, never held whole.
        let result: IngestResult | undefined
        for (const f of files)
          result = await useAsupStore
            .getState()
            .addSource(f.name, `${f.name}:${f.size}:${f.lastModified}`, fileSource(f))
        if (!result) return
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
