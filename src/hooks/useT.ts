import { useMemo } from 'react'
import { createT } from '@/i18n'
import { useAsupStore } from '@/store/asupStore'
import type { Translate } from '@/types/deck'

export function useT(): Translate {
  const lang = useAsupStore((s) => s.lang)
  return useMemo(() => createT(lang), [lang])
}
