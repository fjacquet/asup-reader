import { open } from 'node:fs/promises'
import { basename } from 'node:path'
import { createIngest } from '@engines/ingest'
import type { IngestResult } from '@/types/asup'

// Reads each file on demand, one at a time: a zip is digested entry by entry, never held whole.
// `batch` is kept for callers; files are read strictly in sequence.
export async function ingestPaths(
  files: string[],
  _batch = 20,
): Promise<{ result: IngestResult; unreadable: string[] }> {
  const ing = createIngest()
  const unreadable: string[] = []
  for (const f of files) {
    let fh: Awaited<ReturnType<typeof open>>
    try {
      fh = await open(f, 'r')
    } catch {
      unreadable.push(f)
      continue
    }
    try {
      const { size } = await fh.stat()
      await ing.addSource(basename(f), {
        size,
        read: async (offset, length) => {
          const buf = new Uint8Array(Math.max(0, Math.min(length, size - offset)))
          const { bytesRead } = await fh.read(buf, 0, buf.length, offset)
          return buf.subarray(0, bytesRead)
        },
      })
    } finally {
      await fh.close()
    }
  }
  return { result: ing.result(), unreadable }
}
