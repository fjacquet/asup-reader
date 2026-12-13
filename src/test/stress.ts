import type { DeckInput, SystemDeckData } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { richSystem } from './deck'

const LONG =
  'EVT-SPACE-00009: Core dump capability will be impacted because the space usage exceeds the warning threshold in /ddvar and needs cleaning'

/** Synthetic worst case: 14 systems, 15 long alerts, 20 findings with long values, 10 failed files. */
export function stressInput(): DeckInput {
  const base = richSystem()
  const alerts = Array.from({ length: 15 }, (_, i) => ({
    id: `A${i}`,
    severity: 'WARNING',
    postTime: 'Fri Dec 11 06:36:38 CET 2026',
    class: 'Filesystem',
    object: 'Space=ddvar',
    message: `${LONG} (${i})`,
  }))
  const proto = base.analysis.findings[0] as Finding
  const findings = Array.from({ length: 20 }, (_, i) => ({
    ...proto,
    subject: `subject-${i}-${LONG}`,
    value: `${LONG} ${i}`,
  }))
  const system = (i: number): SystemDeckData => ({
    history: {
      ...base.history,
      latest: {
        ...base.history.latest,
        identity: {
          ...base.history.latest.identity,
          hostname: `dd-host-${i}`,
          uptime:
            ' 17:49:21 up 148 days, 3:21, 2 users, load average: 0.10, 0.20, 0.30, extra text',
        },
      },
    },
    analysis: { ...base.analysis, facts: { ...base.analysis.facts, alerts }, findings },
  })
  return {
    systems: Array.from({ length: 14 }, (_, i) => system(i)),
    failedFiles: Array.from({ length: 10 }, (_, i) => ({
      file: `customer-export-${i}.txt`,
      reason: 'not-asup',
    })),
    customer: 'Stress',
    lang: 'en',
    annex: true,
    units: 'binary',
    now: new Date('2026-12-11T12:00:00'),
  }
}
