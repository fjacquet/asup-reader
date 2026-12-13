import { ErrorBoundary, type FallbackProps } from 'react-error-boundary'
import { Toaster } from 'sonner'
import { Dashboard } from '@/components/Dashboard'
import { DropZone } from '@/components/DropZone'
import { SettingsBar } from '@/components/SettingsBar'
import { useIngest } from '@/hooks/useIngest'
import { useT } from '@/hooks/useT'
import { useTheme } from '@/hooks/useTheme'
import { useAsupStore } from '@/store/asupStore'

function Fallback({ error }: FallbackProps) {
  const t = useT()
  return (
    <div role="alert" className="p-6">
      <h2 className="font-semibold text-red">{t('ui.error.title')}</h2>
      <p>{error instanceof Error ? error.message : String(error)}</p>
    </div>
  )
}

function Shell() {
  const t = useT()
  const { deck, reset } = useAsupStore()
  const { busy, ingest } = useIngest()
  useTheme()

  if (!deck)
    return (
      <main className="mx-auto max-w-3xl p-8">
        <div className="mb-4 flex justify-end">
          <SettingsBar />
        </div>
        <h1 className="mb-6 text-center text-3xl font-semibold text-primary">{t('ui.appTitle')}</h1>
        <DropZone onFiles={(f) => void ingest(f)} busy={busy} variant="hero" />
      </main>
    )
  return (
    <main className="mx-auto flex max-w-screen-2xl flex-col gap-6 p-8">
      <header className="flex items-center gap-4 print:hidden">
        <h1 className="mr-auto text-2xl font-semibold text-primary">{t('ui.appTitle')}</h1>
        <SettingsBar />
        <DropZone onFiles={(f) => void ingest(f)} busy={busy} variant="compact" />
        <button type="button" onClick={reset} className="rounded border border-sub px-4 py-2">
          {t('ui.reset')}
        </button>
      </header>
      <Dashboard />
    </main>
  )
}

export default function App() {
  return (
    <ErrorBoundary FallbackComponent={Fallback}>
      <Shell />
      <Toaster richColors />
    </ErrorBoundary>
  )
}
