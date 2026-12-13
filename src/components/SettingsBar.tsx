import { unitSymbols } from '@/engines/export/units'
import { useT } from '@/hooks/useT'
import { useAsupStore } from '@/store/asupStore'
import { THEMES, type Theme } from '@/store/prefs'
import { LANGS, type Lang, UNITS, type Units } from '@/types/deck'

const LANG_NAMES: Record<Lang, string> = {
  fr: 'Français',
  en: 'English',
  de: 'Deutsch',
  it: 'Italiano',
}
const THEME_KEYS: Record<Theme, string> = {
  auto: 'ui.settings.themeAuto',
  light: 'ui.settings.themeLight',
  dark: 'ui.settings.themeDark',
}
const UNIT_KEYS: Record<Units, string> = {
  binary: 'ui.settings.unitsBinary',
  decimal: 'ui.settings.unitsDecimal',
}
const SELECT = 'rounded border border-sub bg-card px-2 py-1 text-text'

export function SettingsBar() {
  const t = useT()
  const { theme, lang, units, setTheme, setLang, setUnits } = useAsupStore()
  return (
    <div className="flex flex-wrap items-center gap-4 text-sm print:hidden">
      <label className="flex items-center gap-2">
        {t('ui.settings.theme')}
        <select
          className={SELECT}
          value={theme}
          onChange={(e) => setTheme(e.target.value as Theme)}
        >
          {THEMES.map((v) => (
            <option key={v} value={v}>
              {t(THEME_KEYS[v])}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        {t('ui.settings.lang')}
        <select className={SELECT} value={lang} onChange={(e) => setLang(e.target.value as Lang)}>
          {LANGS.map((v) => (
            <option key={v} value={v}>
              {LANG_NAMES[v]}
            </option>
          ))}
        </select>
      </label>
      <label className="flex items-center gap-2">
        {t('ui.settings.units')}
        <select
          className={SELECT}
          value={units}
          onChange={(e) => setUnits(e.target.value as Units)}
        >
          {UNITS.map((v) => (
            <option key={v} value={v}>
              {t(UNIT_KEYS[v], unitSymbols(lang, v))}
            </option>
          ))}
        </select>
      </label>
    </div>
  )
}
