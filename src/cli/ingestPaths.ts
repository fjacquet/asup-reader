import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { createIngest } from '@engines/ingest'
import type { IngestResult } from '@/types/asup'

// Reads files in bounded batches so a long history never sits in memory at once.
export async function ingestPaths(
  files: string[],
  batch = 20,
): Promise<{ result: IngestResult; unreadable: string[] }> {
  const ing = createIngest()
  const unreadable: string[] = []
  for (let i = 0; i < files.length; i += batch) {
    const inputs = (
      await Promise.all(
        files.slice(i, i + batch).map(async (f) => {
          try {
            return { name: basename(f), bytes: new Uint8Array(await readFile(f)) }
          } catch {
            unreadable.push(f)
            return undefined
          }
        }),
      )
    ).filter((x) => x !== undefined)
    ing.add(inputs)
  }
  return { result: ing.result(), unreadable }
}
