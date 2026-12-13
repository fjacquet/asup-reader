import { LANGS, type Lang, UNITS, type Units } from '@/types/deck'

export const THEMES = ['auto', 'light', 'dark'] as const
export type Theme = (typeof THEMES)[number]
export type Prefs = { theme: Theme; lang: Lang; units: Units }

const KEY = 'asup-reader.prefs'

const pick = <T extends string>(list: readonly T[], v: unknown, fb: T): T =>
  list.find((x) => x === v) ?? fb

export const loadPrefs = (fb: Prefs): Prefs => {
  try {
    const o = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Prefs> | null
    return {
      theme: pick(THEMES, o?.theme, fb.theme),
      lang: pick(LANGS, o?.lang, fb.lang),
      units: pick(UNITS, o?.units, fb.units),
    }
  } catch {
    return fb // no storage (node, private mode) or corrupt JSON
  }
}

export const savePrefs = (p: Prefs): void => {
  try {
    localStorage.setItem(KEY, JSON.stringify(p))
  } catch {
    // storage unavailable or full: preferences just don't persist
  }
}
