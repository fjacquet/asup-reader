import { Component, type ReactNode, useEffect } from 'react'
import { Toaster } from 'sonner'
import { Dashboard } from '@/components/Dashboard'
import { DropZone } from '@/components/DropZone'
import { useIngest } from '@/hooks/useIngest'
import { useT } from '@/hooks/useT'
import { useAsupStore } from '@/store/asupStore'

class ErrorBoundary extends Component<
  { title: string; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    const { error } = this.state
    if (!error) return this.props.children
    return (
      <div role="alert" className="p-6">
        <h2 className="font-semibold text-red">{this.props.title}</h2>
        <p>{error.message}</p>
      </div>
    )
  }
}

function Shell() {
  const t = useT()
  const { deck, lang, reset } = useAsupStore()
  const { busy, ingest } = useIngest()
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])

  if (!deck)
    return (
      <main className="mx-auto max-w-3xl p-8">
        <DropZone onFiles={(f) => void ingest(f)} busy={busy} variant="hero" />
      </main>
    )
  return (
    <main className="mx-auto flex max-w-5xl flex-col gap-6 p-8">
      <header className="flex items-center gap-4">
        <h1 className="mr-auto text-2xl font-semibold text-navy">{t('ui.appTitle')}</h1>
        <DropZone onFiles={(f) => void ingest(f)} busy={busy} variant="compact" />
        <button type="button" onClick={reset} className="rounded border border-grey px-4 py-2">
          {t('ui.reset')}
        </button>
      </header>
      <Dashboard />
    </main>
  )
}

export default function App() {
  const t = useT()
  return (
    <ErrorBoundary title={t('ui.error.title')}>
      <Shell />
      <Toaster richColors />
    </ErrorBoundary>
  )
}
