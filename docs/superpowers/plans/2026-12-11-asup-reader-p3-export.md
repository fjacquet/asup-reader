# asup-reader P3 — PPTX deck, Excel workbook, `npm run deck` Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn `ingestAsups` + `analyzeSystem` output into the customer deck (spec §5.5) and the Excel workbook (§5.6), driven headless by `npm run deck` (§5.8). No UI (that is P4).

**Architecture:** `src/engines/export/` holds pure builders: `pptx/slides/<domain>.ts` add slides to a `PptxGenJS` instance from a `SystemDeckData`; `pptx/build.ts` orders them; `xlsx/build.ts` builds the workbook; `annex.ts` decides, once, which ASUP sections fit a slide and which Excel tab holds the rest, so the deck's "voir Excel, onglet X" and the workbook agree. Strings come from i18next through a plain `Translate` function, so engines never import i18next. Task 1 writes every shared type, helper and empty locale file, so Tasks 2–8 and 10 run **in parallel** on disjoint files.

**Tech Stack:** P1/P2 stack + `pptxgenjs` (native charts), SheetJS `xlsx` from the official tarball (vsizer ADR 0002), `i18next`. Tests unzip outputs with `fflate` (already a dependency).

**Spec:** `docs/superpowers/specs/2026-12-11-asup-reader-design.md` §5.5, §5.6, §5.8, §2 anti-goals. Reference implementation: `/Users/fjacquet/Projects/vsizer/src/engines/export/pptx/` and `src/cli/pptx.ts` (read-only, for style).

## Global Constraints

- Engines pure and browser-safe: no `node:*` imports outside tests and `src/cli`. No network. No `new Date()` / `Date.now()` in engines: `now` is injected.
- `private/` never read by implementers or tests. Test data: `src/test/fixtures/asup-rich.txt` and `asup-minimal.txt` through the Task 1 helpers only.
- Imports: aliases with sub-path (`@engines/...`, `@/types/...`, `@/i18n`); same-folder `./x` allowed.
- Strict TS + `noUncheckedIndexedAccess`, no `!`, `import type`, no enums/namespaces, Biome style, tests next to source.
- **Facts only** (spec §1, ADR 0003): slide text states values; colour (orange `E07B00` / red `C0392B` / green `2E8B57`) is the only judgement, and every coloured element traces to `RULES`/`THRESHOLDS` in `src/engines/findings/rules.ts`. Never re-hardcode a threshold number in export code: import `THRESHOLDS`.
- **Nothing silently dropped** (spec §2 anti-goal): every table cut on a slide ends with the note from `t('common.truncated', { shown, total, sheet })`; every annex section that does not fit shows its first `ANNEX.previewLines` lines plus the same note naming its Excel tab.
- All user-visible strings through `t(...)`; keys live in `src/i18n/<lang>/<domain>.json`; every key exists in **both** `fr` and `en`. Numbers via `fmt` (Task 1), never `toFixed` in slide code.
- Slide layout `LAYOUT_WIDE` (13.333 × 7.5 in), font Calibri, monospace annex text Courier New, palette = vsizer `THEME` copied into `pptx/theme.ts`.
- Before the PR (Task 11): `npm outdated` empty, `npm audit` clean (project rule).

## Review Focus

1. **Minimal ASUP** (most facts absent) → every slide still renders with `t('common.notAvailable')` cells, no throw. Test in Task 9 (`asup-minimal.txt` through `buildDeck`).
2. **Several systems** → slides repeat per system in ingest order, hostnames in titles, Excel rows carry a `System` column and tab names never collide. Tests in Tasks 3 and 9/10.
3. **Excel tab names**: section names with `/ \ ? * [ ] :` or > 31 chars → sanitised, ≤ 31 chars, unique; the deck note names exactly that tab. Test in Task 3.
4. **Lines wider than a slide** (ASUP rows of 200+ chars) count as "does not fit", so a clipped line is never shown without the truncation note. Test in Task 3.
5. **Projection absent** (< 3 points) → capacity trend slide shows `t('capacity.insufficientHistory')`, chart still drawn from available points or omitted when 0 points. Test in Task 6.

---

### Task 1: Dependencies, shared types, theme, primitives, format, i18n skeleton, test helpers

**Files:**
- Modify: `package.json` (deps `pptxgenjs`, `i18next`, `xlsx` = `https://cdn.sheetjs.com/xlsx-<latest>/xlsx-<latest>.tgz` — check the latest on cdn.sheetjs.com; script `"deck": "tsx --tsconfig tsconfig.node.json src/cli/deck.ts"` added in Task 11, not here)
- Create: `src/types/deck.ts`, `src/engines/export/format.ts` (+test), `src/engines/export/pptx/theme.ts`, `src/engines/export/pptx/primitives.ts` (+test), `src/i18n/index.ts` (+test), `src/i18n/{fr,en}/{common,fleet,value,capacity,health,annex,rules,xlsx}.json` (all `{}` except `common`), `src/test/deck.ts`

**Interfaces — Produces:**

```ts
// src/types/deck.ts
import type { FailedFile, SystemHistory } from './asup'
import type { SystemAnalysis } from './facts'
export type Lang = 'fr' | 'en'
export type Translate = (key: string, vars?: Record<string, string | number>) => string
export interface SystemDeckData { history: SystemHistory; analysis: SystemAnalysis }
export interface DeckInput {
  systems: SystemDeckData[]; failedFiles: FailedFile[]
  customer: string; lang: Lang; annex: boolean; now: Date
}
export interface Fmt {
  num(n: number | undefined, digits?: number): string   // locale grouping; undefined → t('common.notAvailable')
  pct(n: number | undefined, digits?: number): string   // 87.4 → "87,4 %" (fr) / "87.4%" (en)
  gib(n: number | undefined): string                     // GiB in, "12,3 TiB" when ≥ 1024 else "512 GiB"
  factor(n: number | undefined): string                  // 12.3 → "12,3x"
  date(iso: string | undefined): string                  // ISO date passthrough, undefined → n/a
}
export interface SlideCtx { t: Translate; fmt: Fmt; lang: Lang; now: Date }
```

- `format.ts`: `makeFmt(lang: Lang, t: Translate): Fmt` using `Intl.NumberFormat`.
- `theme.ts`: vsizer `THEME`, `SLIDE_W`, `SLIDE_H`, `FONT`, plus `MONO = 'Courier New'`, `LEVEL_COLOR: Record<FindingLevel | 'ok', string>` (`ok` = green).
- `primitives.ts`:
  - `addTitledSlide(pptx: PptxGenJS, title: string, subtitle?: string): PptxGenJS.Slide`
  - `addTable(slide, columns: string[], rows: string[][], opts: { y: number; maxRows: number; note: (shown: number, total: number) => string; colors?: (string | undefined)[] }): void` — renders the first `maxRows` rows; when cut, adds the note line under the table; `colors[i]` fills row `i`'s first cell.
  - `TABLE_MAX_ROWS = 12`
  - `worstLevel(findings: Finding[]): FindingLevel | 'ok'`
- `src/i18n/index.ts`: `resources` (merged `{ fr: { translation: {...common, fleet: {...}, ...} } }` — each `<domain>.json` nested under its domain key, `common` too) and `createT(lang: Lang): Translate` (i18next `createInstance`, inline resources, `fallbackLng: 'fr'`, same pattern as vsizer `src/cli/i18n.ts`). `common.json` keys: `notAvailable` ("n/d" / "n/a"), `truncated` ("Tronqué : {{shown}} sur {{total}} lignes, voir Excel, onglet {{sheet}}" / "Truncated: {{shown}} of {{total}} rows, see Excel, sheet {{sheet}}"), `yes`, `no`.
- `src/test/deck.ts` (test-only): `richSystem(now?: Date): SystemDeckData` and `minimalSystem(now?: Date): SystemDeckData` (fixture → `ingestAsups` → `analyzeSystem`, default `now = new Date('2026-12-11T12:00:00')`); `slideXml(buf: ArrayBuffer): string[]` (unzip, `ppt/slides/slideN.xml` sorted by N); `testCtx(lang?: Lang): SlideCtx`.

- [ ] **Step 1:** Install deps (`npm install pptxgenjs i18next <sheetjs tarball>`), then `npm outdated` empty and `npm audit` clean.
- [ ] **Step 2: Failing tests**
  - `format.test.ts`: `fr.pct(87.44)` → `'87,4 %'` (normalise the narrow no-break space in the assertion with `.replace(/\s/g, ' ')`); `en.pct(87.44)` → `'87.4%'`; `fr.gib(2048)` contains `'2'` and `'TiB'`; `en.gib(512)` → `'512 GiB'`; `en.factor(12.34)` → `'12.3x'`; `en.num(undefined)` → `'n/a'`.
  - `i18n/index.test.ts`: fr and en have the identical flattened key set; `createT('fr')('common.truncated', {shown: 5, total: 40, sheet: 'S1 X'})` contains `'5'`, `'40'`, `'S1 X'`.
  - `primitives.test.ts`: on a fresh `PptxGenJS`, `addTable` with 20 rows and `maxRows 12` → slide XML contains the note text and row 12's text, not row 13's; with 3 rows → no note; `worstLevel([])` → `'ok'`, with one red → `'red'`.
- [ ] **Step 3:** Run `npx vitest run src/engines/export src/i18n` → FAIL (modules missing).
- [ ] **Step 4:** Implement the files above. Write the PPTX with `pptx.write({ outputType: 'arraybuffer' })`.
- [ ] **Step 5:** Same command → PASS; `npm run typecheck`, `rtk proxy npm run lint` clean.
- [ ] **Step 6: Commit** `feat(export): deck types, theme, table primitive, formatter, i18n skeleton`

### Task 2: Rule labels and conditions (i18n)

**Files:** Modify `src/i18n/{fr,en}/rules.json`; Create `src/i18n/rules.test.ts`

**Interfaces — Produces:** keys `rules.<ruleId>.label` and `rules.<ruleId>.condition` for every `RULES[i].id`, plus `rules.category.<security|configuration|operations>`. Conditions state the threshold in words with the number taken from ADR 0003 / `THRESHOLDS` (e.g. `capacity.used` → fr "Utilisation ≥ 80 % (orange), ≥ 90 % (rouge)"). Ruling: numbers are written into the text here; the test pins them to `THRESHOLDS` so they cannot drift.

- [ ] **Step 1: Failing test** `rules.test.ts`: for each lang and each `RULES` id, `t('rules.<id>.label')` and `.condition` are not the key itself; `t('rules.capacity.used.condition')` contains `String(THRESHOLDS.usedPctOrange)` and `String(THRESHOLDS.usedPctRed)`; `rules.security.certificate.condition` contains `String(THRESHOLDS.certOrangeDays)` and `String(THRESHOLDS.certRedDays)`; `rules.disk.temperature.condition` contains `String(THRESHOLDS.tempOrangeC)`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Fill both JSON files (read `docs/adr/0003-findings-catalogue.md` and `src/engines/findings/evaluate.ts` for each rule's exact condition). **Step 4:** Run → PASS, lint.
- [ ] **Step 5: Commit** `feat(i18n): finding rule labels and conditions`

### Task 3: Annex plan (fit rule + Excel tab names)

**Files:** Create `src/engines/export/annex.ts` (+test); Modify `src/i18n/{fr,en}/annex.json`

**Interfaces — Produces:**

```ts
export const ANNEX = { maxLines: 30, maxCols: 160, previewLines: 5 } as const
export interface AnnexEntry {
  section: string            // Section.name
  lines: string[]            // Section.lines, trailing blank lines removed
  fits: boolean              // lines.length <= maxLines && every line.length <= maxCols
  sheet?: string             // set iff !fits
}
export function planAnnex(snapshot: AsupSnapshot, systemIndex: number): AnnexEntry[]
export function sheetName(raw: string, used: Set<string>): string
```

- `sheetName`: replace `/ \ ? * [ ] :` with `-`, trim, cut to 31 chars; if already in `used`, cut to 28 and append `~2`, `~3`…; adds the result to `used`. `planAnnex` names tabs `S<systemIndex+1> <section>` and shares one `used` set per call (callers pass the same `systemIndex` to deck and workbook, so names match). Sections in file order. Ruling: one tab = raw lines, one per row (spec §5.6 "split into columns when the generic parser succeeded" is deferred to the follow-ups list: raw lines are complete, columns are comfort).
- `annex.json` keys: `title` ("Annexe — {{section}}"), `warningsTitle`, `noWarnings`, `failedFiles`.

- [ ] **Step 1: Failing tests:** `sheetName('A/B:C*?[x]', new Set())` → `'A-B-C---x-'` trimmed rules as specified (assert no forbidden char and length ≤ 31); 40-char name twice in one set → two distinct names, both ≤ 31; `planAnnex(rich latest, 0)` returns one entry per section in order, a section of 31 lines → `fits false` with `sheet` starting `'S1 '`; a short section with one 161-char line → `fits false`; a 3-line section → `fits true`, no `sheet`.
- [ ] **Step 2–4:** FAIL → implement → PASS.
- [ ] **Step 5: Commit** `feat(export): annex fit rule and Excel tab names`

### Tasks 4–8: slide modules (parallel)

Each module exports adders with signature `(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx) => void` (fleet adders take `(pptx, input: DeckInput, ctx)`), owns its `src/i18n/{fr,en}/<domain>.json`, and is tested by building a fresh `PptxGenJS`, calling the adders with `richSystem()` / `testCtx()`, writing, and asserting on `slideXml`: **slide count** and **key texts** (hostname, a formatted value from the fixture's facts). Each slide title includes the system hostname. Tables use `addTable` with `TABLE_MAX_ROWS` and `t('common.truncated', { shown, total, sheet })` naming the Task 10 sheet (`'Alerts'`, `'Disks'`, `'MTrees'`, …, exact names in Task 10). Each task's test also asserts the same adders do not throw on `minimalSystem()`.

### Task 4: Fleet slides — `slides/fleet.ts`, `fleet.json`

- `addTitleSlide(pptx, input, ctx)`: customer, `input.now` date, systems count, period = earliest → latest `generatedOn` across all snapshots.
- `addFleetOverview(pptx, input, ctx)`: one row per system: hostname, model, DD OS, uptime, used % (`capacity.usedPct`), total factor, active alert count, status cell coloured `LEVEL_COLOR[worstLevel(findings)]`. Footer: failed files (`file: reason`) when any.
- `addFleetAttention(pptx, input, ctx)`: one row per system: red count, orange count.
- Test: 2 systems (rich + minimal) → 3 slides; overview XML contains both hostnames; fill colour of the rich row equals `LEVEL_COLOR` of its worst level.
- **Commit** `feat(deck): title, fleet overview and attention summary`

### Task 5: Value slides — `slides/value.ts`, `value.json`

- `addIdentitySlide` (identity, serials, uptime, availability since/system %/FS %), `addValueSlide` (pre-comp vs post-comp as a 2-bar `pptx.ChartType.bar` chart, total/global/local factors 24 h and 7 d, reduction %), `addMtreeSlide` (bar chart of the top 12 MTrees by `comp7d.totalFactor`, table path / pre-comp / factor; bars of MTrees hitting `reduction.mtree` coloured orange), `addCyberSlide` (retention-lock count `n / total`, per-MTree table mode / snapshots, encryption on/off).
- Test: 4 slides; XML contains the fixture hostname and `fmt.factor(compression.totalFactor)`; slide 2 contains a chart part (`ppt/charts/chart*.xml` exists in the unzip).
- **Commit** `feat(deck): identity, value, MTree and cyber slides`

### Task 6: Capacity and performance slides — `slides/capacity.ts`, `capacity.json`

- `addCapacityNowSlide` (size/used/avail/cleanable, used % coloured by `THRESHOLDS.usedPctOrange/Red`, licensed Active Tier vs size), `addCapacityTrendSlide` (line chart of used = `projection.sizeGiB` (or `capacity.sizeGiB`) − `availableGiB` over `capacitySeries`; text: slope, points, window `fromDate → toDate`, `dateFull`/`date90`/`date80`; when `projection` undefined → `t('capacity.insufficientHistory')`; no chart when the series is empty), `addPerfSlide` (line chart read/write MB/s and a second of ops/s over `perf[].time`; `t('capacity.noPerf')` when empty), `addDiskPerfSlide` (top 12 disks by `latencyMs`, columns id / type / latency / busy %).
- Test: 4 slides with rich; with a `SystemDeckData` whose `analysis.projection` is set to `undefined` the trend slide contains the insufficient-history text.
- **Commit** `feat(deck): capacity, trend, performance and disk performance slides`

### Task 7: Health slides — `slides/health.ts`, `health.json`

- `addReplicationSlide` (contexts: ctx, mode, destination, enabled, state, error), `addErrorsSlide` (active alerts table coloured by `THRESHOLDS.redAlertSeverities`, history count, stability counters: reboots, crashes lifetime/since boot, kernel/PCI error line counts), `addHardwareSlide` (enclosures table, disk states, NVRAM errors line + batteries, ports with link/MTU — port rows coloured orange where a `network.*` finding names that port as `subject`), `addSecuritySlide` (certificates kind/subject/valid-until coloured by the matching `security.certificate` finding, NTP, TLS, MFA, enabled services), `addAttentionSlide` (every finding grouped by category: level cell coloured, `t('rules.<id>.label')`, subject, value, source; legend = the distinct rules' `t('rules.<id>.condition')`).
- Test: 5 slides; attention slide contains every `finding.value` of the rich system (or the truncation note naming `'Attention'`).
- **Commit** `feat(deck): replication, errors, hardware, security and attention slides`

### Task 8: Annex slides — `slides/annex.ts` (consumes Task 3; `annex.json` belongs to Task 3, add keys only if missing there)

- `addAnnexSlides(pptx, sys, ctx, systemIndex)`: per `planAnnex(sys.history.latest, systemIndex)` entry one slide, title `t('annex.title', { section })`, text in `MONO` 7 pt: all lines when `fits`, else the first `ANNEX.previewLines` (each cut to `ANNEX.maxCols`) then the `common.truncated` note with `entry.sheet`. Then one warnings slide: `latest.warnings` (`section: message`) or `t('annex.noWarnings')`.
- Test: slide count = sections + 1; a non-fitting section's slide contains its `sheet` name; the warnings slide is last.
- **Commit** `feat(deck): per-section annex and parse warnings`

### Task 9: `buildDeck` (after 4–8)

**Files:** Create `src/engines/export/pptx/build.ts` (+test)

`export async function buildDeck(input: DeckInput, t: Translate): Promise<ArrayBuffer>` — `LAYOUT_WIDE`, title = `customer`; order: title, fleet overview, fleet attention; then per system: identity, value, MTrees, cyber, capacity now, trend, perf, disk perf, replication, errors, hardware, security, attention; then, if `input.annex`, per system its annex (with `systemIndex` = position in `input.systems`).

- Test: rich only, annex off → 3 + 13 = 16 slides; annex on → 16 + sections + 1; rich + minimal, annex on → no throw, both hostnames present; `en` and `fr` builds both succeed.
- **Commit** `feat(deck): assemble the full deck`

### Task 10: Excel workbook (parallel with 4–8, consumes Task 3)

**Files:** Create `src/engines/export/xlsx/build.ts` (+test); Modify `src/i18n/{fr,en}/xlsx.json`

`export function buildWorkbook(input: DeckInput, t: Translate): Uint8Array` (SheetJS `utils.aoa_to_sheet`, `write(wb, { type: 'array', bookType: 'xlsx' })`). Tabs in this order, exact names (not translated, the deck notes cite them): `Systems`, `Alerts` (current + history, column `Scope` = current/history), `Disks`, `Enclosures`, `Ports`, `Licenses`, `MTrees`, `Capacity history`, `Performance`, `Replication`, `Certificates`, `Attention`; then, per system, one tab per non-fitting annex entry (`entry.sheet`, raw lines column A). Every data tab starts with a `System` (hostname) column; header labels translated. Ruling: `Hardware VPD` (spec §5.6) has no extracted facts; its section is in the raw annex tabs; `Ports` added because the hardware slide truncates to it.

- Test: read back with `XLSX.read`; `SheetNames` starts with the 12 names above; every name ≤ 31 chars and unique with rich + minimal; `Disks` row count = rich `facts.disks.length + 1`; each non-fitting annex `sheet` of the rich system exists and its row count = that section's line count.
- **Commit** `feat(xlsx): full-detail workbook`

### Task 11: CLI `npm run deck`, ADR 0004, release gate (after 9 and 10)

**Files:** Create `src/cli/deck.ts` (+test), `docs/adr/0004-deck-annex-truncation.md`; Modify `package.json` (script `deck`, bin `asup-deck`), `.gitignore` (`*.pptx`, `*.xlsx` — a customer deck is customer data), `CLAUDE.md` (one line under Commands)

`runCli(argv: string[]): Promise<number>` — `npm run deck -- <file...> [--out deck.pptx] [--xlsx out.xlsx] [--lang fr|en] [--customer "X"] [--no-annex] [--quiet]`. Defaults: lang `fr`, customer `''`, annex on, `--out` = `<dir of first input>/<first input basename without extension>_deck.pptx` (lands in `private/` when inputs do). Reuse the `asup-dump` file-reading and skip-reporting pattern. Refuse (exit 2, usage on stderr): no files, `--out` not ending `.pptx`, `--xlsx` not ending `.xlsx`, either output path equal to an input, `--lang` not `fr|en`. Exit 1 when no system ingested. Prints written paths unless `--quiet`.

ADR 0004: annex fit rule (`ANNEX` values), preview of 5 lines, tab naming, raw-lines tabs (columns deferred), `TABLE_MAX_ROWS`, Hardware VPD and cloud-tier status not on slides.

- Test (`deck.test.ts`, writes into a `mkdtemp` dir under `os.tmpdir()`): rich fixture → exit 0, `.pptx` exists and unzips; with `--xlsx` → workbook exists; `--out x.txt` → 2; `--lang de` → 2; `--out` = the input path → 2; non-ASUP file only → 1.
- Release gate: `npm run typecheck`, `rtk proxy npm run lint`, `npm run test:coverage` (≥ 75 %), `npm outdated` empty, `npm audit` clean.
- **Commit** `feat(cli): npm run deck, ADR 0004`

## Dependency waves

`[T1] → [T2, T3, T4, T5, T6, T7, T10] → [T8 (needs T3)] → [T9] → [T11]`. T8 may start with T3 if T3 lands first. Disjoint files per task; `src/i18n/<lang>/<domain>.json` split exists so parallel tasks never touch the same file.
