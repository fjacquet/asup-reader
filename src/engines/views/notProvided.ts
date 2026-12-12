import type { SystemDeckData, Translate } from '@/types/deck'
import type { NotProvidedTopic } from '@/types/fifer'
import { emptyView } from './helpers'
import type { View, ViewKind } from './types'

/** Views that are entirely empty when all their topics are missing from the export. */
const WHOLE: Partial<Record<ViewKind, NotProvidedTopic[]>> = {
  perf: ['perf'],
  diskPerf: ['disks'],
  errors: ['alerts', 'stability'],
}

/** Fifer exports lack some topics: say so instead of drawing empty or green views. */
export function applyNotProvided(view: View, sys: SystemDeckData, t: Translate): View {
  const missing = sys.fifer?.notProvided
  if (!missing) return view
  const value = t('fifer.notProvided.value')
  const whole = WHOLE[view.kind]
  if (whole?.every((x) => missing.includes(x))) {
    return {
      ...emptyView(view.id, view.kind, view.title),
      tiles: [{ label: t('fifer.notProvided.label'), value, tone: 'unknown' }],
    }
  }
  if (view.kind === 'hardware') {
    return {
      ...view,
      tiles: [
        { label: t('fifer.notProvided.hardwareLabel'), value, tone: 'unknown' },
        ...view.tiles,
      ],
      tables: view.tables.filter((x) => x.sheet !== 'Enclosures'),
    }
  }
  return view
}
