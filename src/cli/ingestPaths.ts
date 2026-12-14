import { createReadStream } from 'node:fs'
import { access } from 'node:fs/promises'
import { basename } from 'node:path'
import { createIngest } from '@engines/ingest'
import type { IngestResult } from '@/types/asup'

// Streams each file, one at a time: a zip is digested entry by entry, never held whole.
// `batch` is kept for callers; files are read strictly in sequence.
export async function ingestPaths(
  files: string[],
  _batch = 20,
): Promise<{ result: IngestResult; unreadable: string[] }> {
  const ing = createIngest()
  const unreadable: string[] = []
  for (const f of files) {
    try {
      await access(f)
    } catch {
      unreadable.push(f)
      continue
    }
    await ing.addStream(basename(f), createReadStream(f, { highWaterMark: 1 << 20 }))
  }
  return { result: ing.result(), unreadable }
}
