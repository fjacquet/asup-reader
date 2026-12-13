import type { Lang, Units } from '@/types/deck'

const GIB_BYTES = 2 ** 30

/** Capacity is stored in GiB; these convert to the display unit. */
export const toSmall = (gib: number, units: Units): number =>
  units === 'binary' ? gib : (gib * GIB_BYTES) / 1e9

export const toBig = (gib: number, units: Units): number =>
  units === 'binary' ? gib / 1024 : (gib * GIB_BYTES) / 1e12

export function unitSymbols(lang: Lang, units: Units): { small: string; big: string } {
  if (units === 'decimal')
    return lang === 'fr' ? { small: 'Go', big: 'To' } : { small: 'GB', big: 'TB' }
  return lang === 'fr' ? { small: 'Gio', big: 'Tio' } : { small: 'GiB', big: 'TiB' }
}
