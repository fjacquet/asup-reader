# v2.0 — dark mode (web) + de/it translations

## Intent

Two gaps seen in v1: the web page is light only, and the whole product (web, PPTX, Excel) exists
in fr/en only. Customers include German- and Italian-speaking Swiss sites. One PR, released as v2.0
(new languages = visible product change).

## Goals

- Web dashboard follows the OS colour scheme (light/dark).
- `Lang` becomes `'fr' | 'en' | 'de' | 'it'`; every output (web UI, PPTX, XLSX, CLI) works in all four.
- Same key set in all four languages, enforced by test.
- Number formatting follows the language (`Intl` locale; percent sign spacing: fr/de `12 %`, en/it `12%`).

## Non-goals / anti-goals

- Dark PPTX or dark Excel: deliverables stay light (customer-facing, printable).
- No translation of ASUP content (hostnames, alert text from the array stay as parsed).
- No runtime translation service: 100% client-side, no network call.
- A translation never invents Data Domain vocabulary: DD terms (MTree, Cleaning, DDFS, ...) stay in
  English where Dell does.

## Constraints

- Strict TS, Biome, tests next to source; `npm outdated` empty and `npm audit` clean before the PR.
- Unknown is never stated as fact and never coloured green: dark palette keeps `unknown` visibly
  distinct from `ok`.
- Contrast: text vs surface ≥ 4.5:1 in both schemes; white text on `primary` / tone discs checked.

## Approaches

Dark mode:
1. **CSS tokens overridden in `@media (prefers-color-scheme: dark)`** + `color-scheme: light dark`;
   hard-coded `bg-white` / `text-white` become tokens. No JS, no toggle. *(chosen)*
2. Tailwind `dark:` variants on every class — more churn, same result.
3. Manual toggle with persistence — extra state and UI nobody asked for.

Translations:
1. **Claude drafts de/it from the fr/en catalogues, using a shared glossary; humans review later.**
   Parity test generalised to all languages. *(chosen)*
2. Machine API at build time — adds a dependency and a network step; rejected.
3. Wait for human translators — blocks v2.0.

## Design

Dark mode
- `src/index.css`: add dark values for the 10 `--color-*` tokens, plus new tokens `--color-card`
  (replaces `bg-white`) and `--color-on-primary` (replaces `text-white` on primary/discs).
- Components: `ViewSection`, `Tile`, `Chart` (2 spots), `DataTable`, `DropZone`, `ExportPanel`,
  `App` use tokens only; no raw white/black left.
- Charts/discs: tone colours lightened slightly in dark so they hold on a dark card.

Languages
- `Lang` type; `src/i18n/{de,it}/*.json` (11 namespaces); `resources` and `createT` extended;
  `fallbackLng` stays `fr`.
- `defaultLang()` maps `navigator.language` prefix fr/de/it, else en.
- `ExportPanel` selector: Français, English, Deutsch, Italiano.
- CLI `--lang fr|en|de|it`; the "bad --lang" test uses another value.
- `format.ts`: percent spacing per language; `Intl.NumberFormat(lang)` already used for numbers.
- `docs/i18n-glossary.md`: one table of DD terms × 4 languages, the reference for reviewers.
- Parity test: all languages vs `fr`, key-for-key, and same `{{placeholders}}` per key.

## Calls made by me (check these)

- No manual dark toggle (OS preference only).
- Translations ship marked "draft, review welcome" in README and release notes, not in the UI.
- PPTX/Excel stay light in all languages.
- Branch from `main` after merging PR #9.

## Left to the builder

Exact dark hex values (validate contrast), long-text overflow in de (words ~30 % longer: check
PPTX tiles, table headers and the lights legend), glossary wording.
