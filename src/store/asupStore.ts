import { assembleDeckInput } from '@engines/assemble'
import { countSystems, createIngest } from '@engines/ingest'
import type { ByteSource } from '@engines/zip'
import { create } from 'zustand'
import type { IngestResult } from '@/types/asup'
import { type DeckInput, LANGS, type Lang, type Units } from '@/types/deck'
import { loadPrefs, type Prefs, savePrefs, type Theme } from './prefs'

export type AsupInput = { name: string; bytes: Uint8Array }

type State = {
  fileCount: number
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
  /** One input read on demand; a zip is digested entry by entry. `key` tells repeats apart. */
  addSource: (name: string, key: string, src: ByteSource) => Promise<IngestResult>
  setCustomer: (s: string) => void
  setLang: (l: Lang) => void
  setTheme: (t: Theme) => void
  setUnits: (u: Units) => void
  setAnnex: (b: boolean) => void
  reset: () => void
}

// cyrb53: fast 53-bit string hash, enough to tell two files apart without keeping their bytes.
const cyrb53 = (b: Uint8Array): number => {
  let h1 = 0xdeadbeef
  let h2 = 0x41c6ce57
  for (const c of b) {
    h1 = Math.imul(h1 ^ c, 2654435761)
    h2 = Math.imul(h2 ^ c, 1597334677)
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909)
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909)
  return 4294967296 * (2097151 & h2) + (h1 >>> 0)
}
const BATCH = 20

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
  // Raw bytes are never kept: each file is digested on arrival, only its key is remembered.
  let ingest = createIngest()
  const seen = new Set<string>()
  const prefs = loadPrefs({ theme: 'auto', lang: defaultLang(), units: 'binary' })
  // Apply a preference change and persist all three.
  const setPref = (patch: Partial<Prefs>) => {
    update(patch)
    const { theme, lang, units } = get()
    savePrefs({ theme, lang, units })
  }
  return {
    fileCount: 0,
    result: null,
    deck: null,
    customer: '',
    lang: prefs.lang,
    theme: prefs.theme,
    units: prefs.units,
    annex: true,
    addFiles: (added) => {
      const fresh = added.filter((a) => {
        const key = `${a.name}:${a.bytes.length}:${cyrb53(a.bytes)}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })
      for (let i = 0; i < fresh.length; i += BATCH) ingest.add(fresh.slice(i, i + BATCH))
      const result = ingest.result()
      update({ fileCount: seen.size, result })
      return result
    },
    addSource: async (name, key, src) => {
      if (!seen.has(key)) {
        seen.add(key)
        await ingest.addSource(name, src)
        update({ fileCount: seen.size, result: ingest.result() })
      }
      return ingest.result()
    },
    setCustomer: (customer) => update({ customer }),
    setLang: (lang) => setPref({ lang }),
    setTheme: (theme) => setPref({ theme }),
    setUnits: (units) => setPref({ units }),
    setAnnex: (annex) => update({ annex }),
    reset: () => {
      ingest = createIngest()
      seen.clear()
      set({ fileCount: 0, result: null, deck: null, customer: '' })
    },
  }
})
