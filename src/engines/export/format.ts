import type { Fmt, Lang, Translate } from '@/types/deck'

export function makeFmt(lang: Lang, t: Translate): Fmt {
  const na = () => t('common.notAvailable')
  const nf = (digits: number) =>
    new Intl.NumberFormat(lang, { minimumFractionDigits: digits, maximumFractionDigits: digits })
  const num = (n: number | undefined, digits = 0) => (n === undefined ? na() : nf(digits).format(n))
  return {
    num,
    pct: (n, digits = 1) =>
      n === undefined ? na() : lang === 'fr' ? `${num(n, digits)} %` : `${num(n, digits)}%`,
    gib: (n) =>
      n === undefined ? na() : n >= 1024 ? `${num(n / 1024, 1)} TiB` : `${num(n, 0)} GiB`,
    factor: (n) => (n === undefined ? na() : `${num(n, 1)}x`),
    date: (iso) => iso ?? na(),
  }
}
