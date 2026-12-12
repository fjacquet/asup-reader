import i18next from 'i18next'
import type { Lang, Translate } from '@/types/deck'
import enAnnex from './en/annex.json'
import enCapacity from './en/capacity.json'
import enCommon from './en/common.json'
import enDeck from './en/deck.json'
import enFifer from './en/fifer.json'
import enFleet from './en/fleet.json'
import enHealth from './en/health.json'
import enRules from './en/rules.json'
import enUi from './en/ui.json'
import enValue from './en/value.json'
import enXlsx from './en/xlsx.json'
import frAnnex from './fr/annex.json'
import frCapacity from './fr/capacity.json'
import frCommon from './fr/common.json'
import frDeck from './fr/deck.json'
import frFifer from './fr/fifer.json'
import frFleet from './fr/fleet.json'
import frHealth from './fr/health.json'
import frRules from './fr/rules.json'
import frUi from './fr/ui.json'
import frValue from './fr/value.json'
import frXlsx from './fr/xlsx.json'

/** Each `<domain>.json` nested under its domain key (`fleet.title`); common too. */
export const resources = {
  fr: {
    translation: {
      common: frCommon,
      deck: frDeck,
      fleet: frFleet,
      fifer: frFifer,
      value: frValue,
      capacity: frCapacity,
      health: frHealth,
      annex: frAnnex,
      rules: frRules,
      xlsx: frXlsx,
      ui: frUi,
    },
  },
  en: {
    translation: {
      common: enCommon,
      deck: enDeck,
      fleet: enFleet,
      fifer: enFifer,
      value: enValue,
      capacity: enCapacity,
      health: enHealth,
      annex: enAnnex,
      rules: enRules,
      xlsx: enXlsx,
      ui: enUi,
    },
  },
}

export function createT(lang: Lang): Translate {
  const instance = i18next.createInstance()
  void instance.init({
    resources,
    lng: lang,
    fallbackLng: 'fr',
    initAsync: false,
    interpolation: { escapeValue: false },
  })
  const t = instance.getFixedT(lang)
  return (key, vars) => (vars ? t(key, vars) : t(key))
}
