import { assembleDeckInput } from '@engines/assemble'
import { countSystems, ingestAsups } from '@engines/ingest'
import { create } from 'zustand'
import type { IngestResult } from '@/types/asup'
import { type DeckInput, LANGS, type Lang, type Units } from '@/types/deck'
import { loadPrefs, type Prefs, savePrefs, type Theme } from './prefs'

export type AsupInput = { name: string; bytes: Uint8Array }

type State = {
  inputs: AsupInput[]
  result: IngestResult | null
  deck: DeckInput | null
  customer: string
  lang: Lang
  theme: Theme
  units: Units
  annex: boolean
}

type Actions = {
  addFiles: (inputs: AsupInput[]) => IngestResult
  setCustomer: (s: string) => void
  setLang: (l: Lang) => void
  setTheme: (t: Theme) => void
  setUnits: (u: Units) => void
  setAnnex: (b: boolean) => void
  reset: () => void
}

// fr without a navigator (node tests), else the browser language if supported, else en.
export const defaultLang = (): Lang => {
  if (typeof navigator === 'undefined') return 'fr'
  const p = navigator.language?.toLowerCase().slice(0, 2)
  return LANGS.find((l) => l === p) ?? 'en'
}

const buildDeck = (s: State): DeckInput | null =>
  s.result && countSystems(s.result) > 0
    ? assembleDeckInput(
        s.result,
        { customer: s.customer, lang: s.lang, units: s.units, annex: s.annex },
        new Date(),
      )
    : null

export const useAsupStore = create<State & Actions>()((set, get) => {
  // Apply a patch, then rebuild the deck from the merged state.
  const update = (patch: Partial<State>) =>
    set((s) => ({ ...patch, deck: buildDeck({ ...s, ...patch }) }))
  const prefs = loadPrefs({ theme: 'auto', lang: defaultLang(), units: 'binary' })
  // Apply a preference change and persist all three.
  const setPref = (patch: Partial<Prefs>) => {
    update(patch)
    const { theme, lang, units } = get()
    savePrefs({ theme, lang, units })
  }
  return {
    inputs: [],
    result: null,
    deck: null,
    customer: '',
    lang: prefs.lang,
    theme: prefs.theme,
    units: prefs.units,
    annex: true,
    addFiles: (added) => {
      const inputs = [...get().inputs]
      for (const a of added) {
        const same = (k: AsupInput) =>
          k.name === a.name &&
          k.bytes.length === a.bytes.length &&
          k.bytes.every((v, i) => v === a.bytes[i])
        if (!inputs.some(same)) inputs.push(a)
      }
      const result = ingestAsups(inputs)
      update({ inputs, result })
      return result
    },
    setCustomer: (customer) => update({ customer }),
    setLang: (lang) => setPref({ lang }),
    setTheme: (theme) => setPref({ theme }),
    setUnits: (units) => setPref({ units }),
    setAnnex: (annex) => update({ annex }),
    reset: () => set({ inputs: [], result: null, deck: null, customer: '' }),
  }
})
