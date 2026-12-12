import type { IngestResult } from '@/types/asup'
import type { DeckInput, Lang } from '@/types/deck'
import { analyzeSystem } from './analyze'
import { analyzeFifer } from './analyzeFifer'

export function assembleDeckInput(
  result: IngestResult,
  opts: { customer: string; lang: Lang; annex: boolean },
  now: Date,
): DeckInput {
  return {
    systems: [
      ...result.systems.map((history) => ({ history, analysis: analyzeSystem(history, now) })),
      ...result.fifer.map((e) => analyzeFifer(e, now)),
    ],
    failedFiles: result.failedFiles,
    ...opts,
    now,
  }
}
