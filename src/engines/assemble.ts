import type { IngestResult } from '@/types/asup'
import type { DeckInput, Lang } from '@/types/deck'
import { analyzeSystem } from './analyze'

export function assembleDeckInput(
  result: IngestResult,
  opts: { customer: string; lang: Lang; annex: boolean },
  now: Date,
): DeckInput {
  return {
    systems: result.systems.map((history) => ({ history, analysis: analyzeSystem(history, now) })),
    failedFiles: result.failedFiles,
    ...opts,
    now,
  }
}
