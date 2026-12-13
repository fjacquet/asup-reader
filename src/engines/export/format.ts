import type { Fmt, Lang, Translate, Units } from '@/types/deck'
import { toBig, toSmall, unitSymbols } from './units'

export function makeFmt(lang: Lang, t: Translate, units: Units = 'binary'): Fmt {
  const unit = unitSymbols(lang, units)
  const na = () => t('common.notAvailable')
  const nf = (digits: number) =>
    new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const num = (n: number | undefined, digits = 0) => (n === undefined ? na() : nf(digits).format(n))
  return {
    num,
    pct: (n, digits = 1) =>
      n === undefined
        ? na()
        : lang === 'fr' || lang === 'de'
          ? `${num(n, digits)} %`
          : `${num(n, digits)}%`,
    gib: (n) => {
      if (n === undefined) return na()
      return toSmall(n, units) >= (units === 'binary' ? 1024 : 1000)
        ? `${num(toBig(n, units), 1)} ${unit.big}`
        : `${num(toSmall(n, units), 0)} ${unit.small}`
    },
    big: (g) => toBig(g, units),
    small: (g) => toSmall(g, units),
    unit,
    factor: (n) => (n === undefined ? na() : `${num(n, 1)}x`),
    date: (iso) => iso ?? na(),
  }
}
