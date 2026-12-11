import { useAsupStore } from '@/store/asupStore'
import { AttentionSummary } from './AttentionSummary'
import { ExportPanel } from './ExportPanel'
import { ParseWarnings } from './ParseWarnings'
import { SystemTable } from './SystemTable'

export function Dashboard() {
  const deck = useAsupStore((s) => s.deck)
  if (!deck) return null
  return (
    <div className="flex flex-col gap-6">
      <SystemTable deck={deck} />
      <AttentionSummary deck={deck} />
      <ParseWarnings deck={deck} />
      <ExportPanel />
    </div>
  )
}
