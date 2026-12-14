import i18next from 'i18next'
import type { Lang, Translate } from '@/types/deck'
import deAnnex from './de/annex.json'
import deCapacity from './de/capacity.json'
import deCommon from './de/common.json'
import deDeck from './de/deck.json'
import deFifer from './de/fifer.json'
import deFleet from './de/fleet.json'
import deHealth from './de/health.json'
import deResilience from './de/resilience.json'
import deRules from './de/rules.json'
import deStorage from './de/storage.json'
import deUi from './de/ui.json'
import deValue from './de/value.json'
import deXlsx from './de/xlsx.json'
import enAnnex from './en/annex.json'
import enCapacity from './en/capacity.json'
import enCommon from './en/common.json'
import enDeck from './en/deck.json'
import enFifer from './en/fifer.json'
import enFleet from './en/fleet.json'
import enHealth from './en/health.json'
import enResilience from './en/resilience.json'
import enRules from './en/rules.json'
import enStorage from './en/storage.json'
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
import frResilience from './fr/resilience.json'
import frRules from './fr/rules.json'
import frStorage from './fr/storage.json'
import frUi from './fr/ui.json'
import frValue from './fr/value.json'
import frXlsx from './fr/xlsx.json'
import itAnnex from './it/annex.json'
import itCapacity from './it/capacity.json'
import itCommon from './it/common.json'
import itDeck from './it/deck.json'
import itFifer from './it/fifer.json'
import itFleet from './it/fleet.json'
import itHealth from './it/health.json'
import itResilience from './it/resilience.json'
import itRules from './it/rules.json'
import itStorage from './it/storage.json'
import itUi from './it/ui.json'
import itValue from './it/value.json'
import itXlsx from './it/xlsx.json'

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
      resilience: frResilience,
      storage: frStorage,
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
      resilience: enResilience,
      storage: enStorage,
      rules: enRules,
      xlsx: enXlsx,
      ui: enUi,
    },
  },
  de: {
    translation: {
      common: deCommon,
      deck: deDeck,
      fleet: deFleet,
      fifer: deFifer,
      value: deValue,
      capacity: deCapacity,
      health: deHealth,
      annex: deAnnex,
      resilience: deResilience,
      storage: deStorage,
      rules: deRules,
      xlsx: deXlsx,
      ui: deUi,
    },
  },
  it: {
    translation: {
      common: itCommon,
      deck: itDeck,
      fleet: itFleet,
      fifer: itFifer,
      value: itValue,
      capacity: itCapacity,
      health: itHealth,
      annex: itAnnex,
      resilience: itResilience,
      storage: itStorage,
      rules: itRules,
      xlsx: itXlsx,
      ui: itUi,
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
