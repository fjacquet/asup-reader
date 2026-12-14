import { countSystems } from '@engines/ingest'
import { useState } from 'react'
import { toast } from 'sonner'
import { createT } from '@/i18n'
import { useAsupStore } from '@/store/asupStore'
import type { IngestResult } from '@/types/asup'

async function* chunksOf(f: File): AsyncGenerator<Uint8Array> {
  // Older engines (and jsdom) have no Blob.stream: read the file whole there.
  if (typeof f.stream !== 'function') {
    yield new Uint8Array(await f.arrayBuffer())
    return
  }
  const reader = f.stream().getReader()
  try {
    for (let r = await reader.read(); !r.done; r = await reader.read()) yield r.value
  } finally {
    reader.releaseLock()
  }
}

export function useIngest(): { busy: boolean; ingest(files: File[]): Promise<void> } {
  const [busy, setBusy] = useState(false)
  return {
    busy,
    async ingest(files) {
      setBusy(true)
      const t = createT(useAsupStore.getState().lang)
      try {
        // Each file is read as a stream: a big zip is digested entry by entry, never held whole.
        let result: IngestResult | undefined
        for (const f of files)
          result = await useAsupStore
            .getState()
            .addStream(f.name, `${f.name}:${f.size}:${f.lastModified}`, chunksOf(f))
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
