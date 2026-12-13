import { useRef, useState } from 'react'
import { useT } from '@/hooks/useT'

type Props = { onFiles(files: File[]): void; busy: boolean; variant: 'hero' | 'compact' }

const ACCEPTED = /\.(txt|gz|zip|xlsx)$/i

export function DropZone({ onFiles, busy, variant }: Props) {
  const t = useT()
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  const emit = (list: FileList | null) => {
    const files = Array.from(list ?? []).filter((f) => ACCEPTED.test(f.name))
    if (files.length > 0) onFiles(files)
  }
  const hero = variant === 'hero'

  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: drag-drop is a progressive extra; the Browse button is the accessible path
    <div
      onDragOver={(e) => {
        e.preventDefault()
        if (!busy) setOver(true)
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        e.preventDefault()
        setOver(false)
        if (!busy) emit(e.dataTransfer.files)
      }}
      className={`flex flex-col items-center gap-2 rounded-lg border-2 border-dashed text-center ${
        over ? 'border-accent bg-surface' : 'border-sub'
      } ${hero ? 'p-12' : 'p-4'}`}
    >
      {hero && <h2 className="text-xl font-semibold text-primary">{t('ui.drop.title')}</h2>}
      {hero && <p>{t('ui.drop.intro')}</p>}
      {hero && <p className="text-sub">{t('ui.drop.hint')}</p>}
      <input
        ref={input}
        data-testid="drop-input"
        type="file"
        multiple
        accept=".txt,.gz,.zip,.xlsx"
        hidden
        disabled={busy}
        onChange={(e) => {
          emit(e.target.files)
          e.target.value = ''
        }}
      />
      <button
        type="button"
        disabled={busy}
        onClick={() => input.current?.click()}
        className="rounded bg-primary px-4 py-2 text-on-primary disabled:opacity-50"
      >
        {busy ? t('ui.drop.busy') : hero ? t('ui.drop.browse') : t('ui.drop.addMore')}
      </button>
      {hero && <p className="text-sm text-sub">{t('ui.drop.privacy')}</p>}
    </div>
  )
}
