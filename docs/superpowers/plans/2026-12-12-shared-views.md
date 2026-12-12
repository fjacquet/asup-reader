# Shared Views Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** One pure `View` model computed once per section. The deck (pptxgenjs) and the public web page (React) both render it, so they show the same information.

**Architecture:**
- Pure builders in `src/engines/views/` turn `SystemDeckData` and a `SlideCtx` into `View` objects.
- One generic pptx renderer (`src/engines/export/pptx/render.ts`) and one set of React components (`src/components/view/`) draw any `View`.
- The per-slide pptx code in `slides/*.ts` is deleted as each module is ported.

**Tech Stack:**
- TypeScript strict + `noUncheckedIndexedAccess`;
- pptxgenjs 4.0.1, React 19, Tailwind 4, Zustand, i18next `createT`;
- Vitest + Testing Library, Biome.
- No new runtime dependency.

**Spec:** `docs/superpowers/specs/2026-12-12-shared-views-design.md`
**Rules audit applied:** `.superpowers/sdd/2026-12-12-shared-views/rules-audit.md`

**Waves:** [T1] → [T2, T3, T4, T7] → [T5] → [T6, T8]

## Global Constraints

- **KISS, DRY, functional** (user directive):
  - View builders are pure `(sys, ctx, i) => View`: no mutation of inputs, no classes, no I/O.
  - Renderers compute no business value: no level, threshold, title or order decision.
  - A helper used by more than one builder lives once in `views/helpers.ts`. Never re-write one in a builder.
- Colors in views are semantic `Tone`s, never hex. Each renderer maps them from one table: `TONE_COLOR` (pptx), `TONE_VAR` (web).
- An unknown value is never stated as fact or shown green. `tone: 'unknown'` means grey.
- No ASUP content leaves the browser. No new runtime dependency. No chart library.
- `private/` holds real customer ASUPs:
  - never read it, never stage it, never `git add .` or `-A`;
  - tests use `src/test/fixtures/asup-rich.txt` and `asup-minimal.txt` only.
- **i18n:**
  - The fr and en files keep the same keys (`src/i18n/index.test.ts` enforces this).
  - Every new key is listed below with its exact en and fr strings, in the task that owns it.
  - T1 adds every key that wave 2 needs, so T2–T4 add no keys. Only T4 deletes keys in wave 2 (in `health.json`). T6 edits `annex.json` and T8 edits `ui.json`, so the two never edit the same file.
- **Target ES2022:** the app lib has no `toSorted`, `toReversed` or `findLast`. Use `[...xs].sort()` and `[...xs].reverse()`.
- **Conventions:**
  - Biome: single quotes, no semicolons, 2 spaces, 100 cols;
  - `import type`; no enums or namespaces;
  - tests sit next to the source as `*.test.ts(x)`;
  - aliases `@/…`, `@engines/…`, `@utils/…`.
- **Verify with:**
  - `npm run typecheck`;
  - `./node_modules/.bin/biome check .` (not `npm run lint`, which RTK rewrites);
  - `npx vitest run`.
- Commit with `git commit -F <file>`, staging explicit paths. The message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_0148C11Xh11ijjNoMLbuCWUS
  ```

## Review Focus

1. **Minimal fixture** (most facts undefined):
   - every view still builds;
   - no `undefined`, `NaN` or empty table without headers;
   - no green tone on unknown data.
   Owner: every builder test (T2–T6) runs on `minimalSystem()`.
2. **Very long cell text** (alert messages, MTree paths): the pptx cell is clipped at `ANNEX.cellMax`, while the web shows full text that wraps. Owner: T1 and T7.
3. **Table longer than the space:**
   - the truncation note sits directly under the last shown row, never over it;
   - the web shows every row.
   Owner: T1 and T7.
4. **Several systems vs one:**
   - fleet views exist only when there are 2 or more systems;
   - failed files and parser warnings still appear with 1 system;
   - tile links point to the right slide and anchor for system 2.
   Owner: T5 and T6.
5. **fr vs en:** the same view count and order in both languages, and no raw i18n key such as `deck.title.x` in output. Owner: T5.

---

## Model (T1 defines it; every later task consumes it)

```ts
// src/engines/views/types.ts
import type { FindingLevel } from '@/types/facts'
export type Level = FindingLevel | 'ok'
export type Tone = Level | 'unknown' | 'primary' | 'accent' | 'muted'
export interface Tile { label: string; value: string; tone: Tone; link?: string }   // link = target View.id
export interface Fact { label: string; value: string; tone?: Tone }
export interface ViewTable {
  title?: string; headers: string[]; rows: string[][]
  tones?: (Tone | undefined)[]        // first-cell fill per row
  sheet?: string                      // Excel tab named in the truncation note
}
export interface Series {
  name: string; values: number[]; tone: Tone
  tones?: Tone[]                      // per point (bar only), e.g. flagged MTrees orange
  dashed?: boolean
}
export type Chart =
  | { kind: 'doughnut'; slices: { label: string; value: number; tone: Tone }[]; percent?: boolean }
  | { kind: 'bar'; horizontal: boolean; categories: string[]; series: Series[]; axis?: string }   // categories in reading order (worst first); renderers handle orientation
  | { kind: 'line'; categories: string[]; series: Series[]; axis?: string }   // thresholds = dashed series
export type ViewKind = 'title' | 'fleet' | 'fleetAttention' | 'summary' | DetailKey | 'annex'
export interface View {
  id: string            // unique in the deck, also the web anchor: 'title', 'fleet', 's0-summary', 's0-cyber', 's0-annex-3', 's0-annex-warnings'
  kind: ViewKind
  title: string         // full message title, host included ("host — 58.0% used")
  subtitle?: string
  tiles: Tile[]; charts: Chart[]; tables: ViewTable[]; facts: Fact[]
  text: string[]        // short free paragraph (annex only); rendered proportional, never mono
  notes: string[]       // footnotes ("Full history: see Excel…", "Continued in Excel tab …")
}
export type ViewBuilder = (sys: SystemDeckData, ctx: SlideCtx, sysIndex: number) => View
```

`DetailKey`, `DETAIL_KEYS` and `detailOffset` move from `pptx/detail.ts` to `src/engines/views/keys.ts`, and `pptx/detail.ts` is deleted. The keys and their order stay the same. `detailOffset` stays only until T5 removes its last consumers (`slides/summary.ts`, `pptx/build.test.ts`). Then T5 deletes it.

---

### Task 1: View types, helpers, generic pptx renderer, wave-2 i18n keys

**Files:**
- Create: `src/engines/views/types.ts` (the model above), `src/engines/views/keys.ts`, `src/engines/views/helpers.ts`, `src/engines/views/helpers.test.ts`
- Create: `src/engines/export/pptx/render.ts`, `src/engines/export/pptx/render.test.ts`
- Modify:
  - `src/engines/export/pptx/theme.ts` (add `TONE_COLOR`);
  - `src/engines/export/pptx/layout.ts`:
    - move `messageTitle` and `statusWord` out; `addMessageSlide` imports `messageTitle` from helpers;
    - `addStatusTile` puts `hyperlink` on the frame shape only, not on the value text;
  - `src/engines/export/pptx/layout.test.ts` (move the `messageTitle` cases to `helpers.test.ts`);
  - `src/engines/export/pptx/primitives.ts` (move `worstLevel` out), `primitives.test.ts` (move the `worstLevel` cases to `helpers.test.ts`);
  - `src/engines/export/pptx/build.ts`:
    - `Add` becomes `(pptx, sys, ctx, i: number) => void`;
    - the loop becomes `for (const [i, sys] of input.systems.entries())` and calls `ADDERS[k](pptx, sys, ctx, i)`;
    - imports `DETAIL_KEYS`/`DetailKey` from `@engines/views/keys`;
  - `src/engines/export/pptx/build.test.ts` (import `detailOffset` from `@engines/views/keys`);
  - `src/engines/export/pptx/slides/{summary,fleet,health,value}.ts` and `slides/{summary,fleet}.test.ts` (imports of `worstLevel`, `statusWord`, `detailOffset` → helpers; `colorOf` stays in `slides/health.ts` until T4 deletes the file);
  - `src/engines/export/xlsx/build.ts`, `src/engines/export/xlsx/build.test.ts` (import `statusWord`, `worstLevel` from `@engines/views/helpers`);
  - `src/i18n/{en,fr}/deck.json`, `src/i18n/{en,fr}/health.json` (the wave-2 keys below).
- Delete: `src/engines/export/pptx/detail.ts`

**Interfaces:**
- **Produces** (in `helpers.ts`; moved code keeps its behavior):
  - `worstLevel(findings: Finding[]): Level` (from `primitives.ts`);
  - `levelOf(findings: Finding[], rule: RegExp, known: boolean): Tone` (`'unknown'` when `!known`);
  - `subjectTone(findings: Finding[], ruleIds: string[], subject: string): Tone | undefined`. This is today's `colorOf` from `slides/health.ts`: `undefined` when the worst level is `ok`;
  - `countLevel(findings: Finding[], level: FindingLevel): number`;
  - `messageTitle(host: string, message: string): string` (from `layout.ts`, 90-char cut);
  - `statusWord(t, level: Level): string` (from `layout.ts`);
  - `uptimeDays(t, uptime: string | undefined): string`. It returns `t('fleet.uptimeDays', { count })` from `/\bup\s+(\d+)\s+days?\b/`, else `t('common.notAvailable')`. The regex comes from `slides/fleet.ts`;
  - `na(t, v: string | number | undefined): string`;
  - `yn(t, v: boolean | undefined): string`;
  - `dropEmptyColumns(table: ViewTable, na: string): ViewTable`, which removes columns whose every row cell is `''` or `na`. Only `buildViews` calls it (T5);
  - `emptyView(id, kind, title): View` (all arrays empty).
- **Produces:**
  - `TONE_COLOR: Record<Tone, string>` in `theme.ts` = `{ ...LEVEL_COLOR, unknown: THEME.grey, primary: THEME.navy, accent: THEME.teal, muted: THEME.ice }`.
  - `renderView(pptx: PptxGenJS, view: View, slideOf: (id: string) => number | undefined, t: Translate): void` in `render.ts`. It needs `t` only for the truncation note (`common.truncated` with `{ shown, total, sheet }`).
- **i18n keys added here** (en / fr):
  - `deck.title.mtree`: change to `"{{count}} MTrees"` / `"{{count}} MTrees"`;
  - `deck.title.mtreeFlagged`: `"{{count}} MTrees, {{flagged}} flagged"` / `"{{count}} MTrees, {{flagged}} signalés"`;
  - `health.errors.tile.active`: `"Active alerts"` / `"Alertes actives"`;
  - `health.errors.tile.history`: `"Alerts in history"` / `"Alertes dans l'historique"`;
  - `health.errors.tile.reboots`: `"Reboots"` / `"Redémarrages"`;
  - `health.errors.tile.crashes`: `"Crashes since boot"` / `"Plantages depuis le démarrage"`;
  - `health.errors.fact.crashesLifetime`: `"Crashes (lifetime)"` / `"Plantages (total)"`;
  - `health.errors.fact.kernel`: `"Kernel error lines"` / `"Lignes d'erreur noyau"`;
  - `health.errors.fact.pci`: `"PCI error lines"` / `"Lignes d'erreur PCI"`;
  - `health.hardware.fact.total`: `"Disks total"` / `"Disques au total"`;
  - `health.hardware.fact.failed`: `"Failed disks"` / `"Disques en panne"`;
  - `health.hardware.fact.nvram`: `"NVRAM errors"` / `"Erreurs NVRAM"`;
  - `health.hardware.fact.batteries`: `"Batteries"` / `"Batteries"`;
  - `health.security.fact.ntp`: `"NTP enabled"` / `"NTP activé"`;
  - `health.security.fact.ntpServer`: `"Last NTP sync"` / `"Dernière synchro NTP"`;
  - `health.security.fact.tls`: `"TLS version"` / `"Version TLS"`;
  - `health.security.fact.mfa`: `"MFA enforced"` / `"MFA imposée"`;
  - `health.security.fact.services`: `"Enabled services"` / `"Services activés"`;
  - `health.replication.tile.healthy`: `"Healthy contexts"` / `"Contextes sains"`;
  - `health.replication.tile.total`: `"Contexts"` / `"Contextes"`.

- [ ] **Step 1: Write failing tests**

`helpers.test.ts`:
- `dropEmptyColumns` drops a column that is all `'n/a'` and keeps its header alignment;
- `worstLevel([])` is `'ok'`, plus the moved `worstLevel` and `messageTitle` cases;
- `levelOf(…, false)` is `'unknown'`;
- `subjectTone` is `undefined` with no matching finding, and `'red'` for a red finding on that subject;
- `uptimeDays(t, '10:22 up 308 days, 4:01')` equals `t('fleet.uptimeDays', { count: 308 })`, and `uptimeDays(t, 'garbage')` is `n/a`.

`render.test.ts` (use `slideXml` from `src/test/deck.ts`):
- `'renders title, tiles, chart and table in layout B'`: a view with 3 tiles, 1 bar chart, 1 table. The XML contains the title, every tile value and the table header; there is exactly one `<c:chart`.
- `'full-width table when there is no chart'`: the table frame `cx` is greater than 10in in EMU (`> 9144000`).
- `'wraps 6 tiles into 2 rows below the subtitle'`: a view with a subtitle and 6 tiles. Every tile frame `y` is at least 1.5in in EMU (`>= 1371600`). There are exactly 2 distinct tile `y` values.
- `'facts render as a 2-column table without header'`: facts `[{label:'TLS', value:'TLSv1.2'}]` produce an `a:tbl` containing `TLS` and `TLSv1.2`, and the first row is the fact itself (no navy header fill).
- `'tile value is not a hyperlink'`: a tile with `link` resolves to slide 5. Exactly one `hlinksldjump` sits on the tile frame, and no `<a:hlinkClick` appears inside the value text run.
- `'truncation note sits under the last shown row'`: a table with 40 rows prints the `common.truncated` text. The note `y` is at least the table `y` plus (shown rows + 1) × the row height used.
- `'clips long cells at ANNEX.cellMax'`.
- `'renders annex text as proportional font'`: the text runs use `FONT`, never `Courier` or `Consolas`.
- `'horizontal bar lists the first category on top'`: categories `['a','b','c']` appear in the chart XML category cache as `c, b, a`.
- `'per-point tones color each bar'`: a series with `tones: ['accent','orange']` gives a chart XML that contains both `TONE_COLOR.accent` and `TONE_COLOR.orange`.
- `'dashed series render as a second dashed line group'`: a line chart with one solid series and one `dashed` series. The chart XML contains `prstDash val="dash"` exactly once per dashed series.

- [ ] **Step 2:** `npx vitest run src/engines/views src/engines/export/pptx/render.test.ts`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement.**

`renderView` reuses `addTitledSlide`, `addStatusTile` (link on the shape only), `addTable` and `addFootnote`.

Layout:
- Title bar. Subtitle, when present, at y 1.05.
- Tiles start at `y = subtitle ? 1.5 : 1.2`, height 1.0, gap 0.15:
  - rows = `ceil(n / 4)`, per row = `ceil(n / rows)`, so 6 tiles give 3 + 3 and 5 tiles give 3 + 2;
  - tile width splits `SLIDE_W - 1` evenly per row.
- Body starts below the last tile row.
- If `charts.length`, they stack in `LAYOUT_B.chart`'s box (clipped to the body top), which is split vertically when there are 2.
- Tables, then the facts as a 2-column table (no header row; label column bold), stack in the right column. They go full width when there is no chart.
- Rows shown per table = `min(rows, floor(remaining height / SLIDE_BODY.rowH) - 1)`.
- The truncation note goes right under the shown rows: `t('common.truncated', { shown, total, sheet })`.
- `text` renders at 11pt in `FONT`.
- `notes` are joined with `\n` into `addFootnote`.
- Chart mapping:
  - `doughnut` → `ChartType.doughnut` (holeSize 55, legend bottom, `showPercent` when `percent`);
  - `bar` → `ChartType.bar` with `barDir` `bar`/`col`. When `horizontal`, reverse categories and values, because pptx draws the first category at the bottom. A series with `tones` sets `chartColors` per point;
  - `line` → `ChartType.line`. Dashed series go in a second line group of a multi-type chart, with `lineDash: 'dash'` and `lineDataSymbol: 'none'`, as `addCapacityTrendSlide` does today (`lineDash` is chart-wide).
- Colors always come from `TONE_COLOR`.

- [ ] **Step 4:** run the tests, `npm run typecheck`, then the whole `npx vitest run` (the i18n parity test included). Expected: PASS. No slide content changes yet.

- [ ] **Step 5: Commit** `feat(views): view model, helpers and generic pptx renderer`.

---

### Task 2: Value views (identity, value, mtree, cyber)

**Files:**
- Create: `src/engines/views/value.ts`, `src/engines/views/value.test.ts`
- Modify: `src/engines/export/pptx/build.ts` (swap these 4 `ADDERS` entries only; no other line)
- Delete: `src/engines/export/pptx/slides/value.ts`, `value.test.ts`. Move each existing assertion that still applies into `views/value.test.ts`, on view data.

**Interfaces:**
- **Consumes:** the T1 model, helpers and keys. Adds no i18n key.
- **Produces:** `identityView`, `valueView`, `mtreeView`, `cyberView`: `ViewBuilder`, with ids `s${i}-identity` etc.
- **In `build.ts`:** each of the 4 entries becomes `(pptx, sys, ctx, i) => renderView(pptx, identityView(sys, ctx, i), () => undefined, ctx.t)`.

- [ ] **Step 1: Write failing tests** on `richSystem()` and `minimalSystem()`.
  - **Identity:**
    - tiles are availability (`accent`) plus uptime (`accent`);
    - the uptime tile value equals `uptimeDays(t, identity.uptime)`, which is `t('fleet.uptimeDays', { count: N })` on rich and `n/a` on minimal when there is no match;
    - the raw uptime string never appears in a tile.
  - **MTree:**
    - the title uses `deck.title.mtree` when no MTree is flagged, else `deck.title.mtreeFlagged` with `flagged` = the count;
    - the bar series has `tones`: `orange` for paths flagged by `reduction.mtree` (`subjectTone`), `accent` otherwise;
    - the table keeps its `Pre-comp` column here (dropping happens in `buildViews`, T5).
  - **Cyber:**
    - doughnut slices are locked → `primary`, unlocked → `muted`;
    - no `red`/`orange`/`ok` tone anywhere in the view, since retention lock is a fact;
    - encryption is a `Fact`, not a note.
  - **Value:** chart categories are Pre-comp and Post-comp, and the series `tones` is `['primary','accent']`; the factor table keeps rows.
  - **All four:** on the minimal fixture, `JSON.stringify(view)` has no `undefined` or `NaN`.
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3:** implement by porting the logic of `slides/value.ts`. Content stays as today except the fixes above. Titles go through `messageTitle(host, message ?? topic)`.
- [ ] **Step 4:** `npx vitest run`, typecheck, biome. Expected: PASS. `build.test.ts` still finds 14 slides per system.
- [ ] **Step 5: Commit** `refactor(views): value slides as pure views`.

---

### Task 3: Capacity views (capacityNow, capacityTrend, perf, diskPerf)

**Files:**
- Create: `src/engines/views/capacity.ts`, `src/engines/views/capacity.test.ts`
- Modify: `src/engines/export/pptx/build.ts` (swap these 4 `ADDERS` entries only)
- Delete: `src/engines/export/pptx/slides/capacity.ts`, `capacity.test.ts` (port the assertions)

Same shape as Task 2. It adds no i18n key.

- **Builders:** `capacityNowView`, `capacityTrendView`, `perfView`, `diskPerfView`.
- **capacityNow:**
  - the used tone is `levelOf(findings, /^capacity\.used$/, pct !== undefined)`, the same source as the summary tile. Do not recompute it from `THRESHOLDS`;
  - doughnut slices (`percent: true`): used with that tone, cleanable `orange` and free `muted`;
  - the table is metric/value as today, and the used row's `tones` entry is that tone.
- **capacityTrend:**
  - a line chart whose used series is `accent`;
  - the 80% and 90% reference lines are `dashed` series with tones `orange`/`red`. Their values come from `THRESHOLDS` (a displayed reference, not a level);
  - projection rows go in a table;
  - a note points to the Excel sheet.
- **perf:**
  - 2 line charts (MB/s, ops/s);
  - category labels are short `MM-DD HH:mm`, from `ts.slice(5, 16).replace('T', ' ')`. Test: no category label contains `T` followed by a digit, or a 4-digit year;
  - a peak/average table.
- **diskPerf:**
  - a horizontal bar chart of the top 12 by latency, worst first (no `.reverse()`: the renderer handles orientation);
  - the table (truncated, sheet `Disks`).
- **Tests:**
  - rich and minimal fixtures, plus the perf label test above;
  - `diskPerfView` categories are in descending latency;
  - `capacityTrendView` on `minimalSystem()` has no chart and no `NaN`.
- **Commit:** `refactor(views): capacity and perf slides as pure views`.

---

### Task 4: Health views (replication, errors, hardware, security, attention)

**Files:**
- Create: `src/engines/views/health.ts`, `src/engines/views/health.test.ts`
- Modify:
  - `src/engines/export/pptx/build.ts` (swap these 5 `ADDERS` entries only);
  - `src/i18n/{en,fr}/health.json`: delete the keys this task makes unused (`health.errors.history`, `health.errors.stability`, `health.hardware.disks`, `health.hardware.nvram`, `health.security.ntp`, `.tls`, `.mfa`, `.services`), in both languages.
- Delete: `src/engines/export/pptx/slides/health.ts`, `health.test.ts` (port the assertions)

Same shape as Task 2. It uses the `health.*.tile.*` and `health.*.fact.*` keys added by T1.

- **No loose text lines** (spec goal 4). The old `lines(...)` helper calls become:
  - **errors:**
    - tiles:
      - active alerts, tone `levelOf(findings, /^alerts\.active$/, true)`;
      - alerts in history, `primary`;
      - reboots, `primary`, or `unknown` when undefined;
      - crashes since boot, tone `levelOf(findings, /^stability\.crash$/, crashesSinceBoot !== undefined)`. There is no threshold in the view;
    - facts: crashes lifetime, kernel error lines, PCI error lines;
    - the alerts table, with row tones from `subjectTone(findings, ['alerts.active'], a.id)`;
  - **hardware:**
    - doughnut in use / spare / failed;
    - facts for disks total, failed (omit the fact when `failed` is undefined; never print "n/a failed"), NVRAM errors and batteries;
    - enclosures and ports tables (port tones via `subjectTone`);
  - **security:**
    - facts for NTP enabled, last NTP sync, TLS version, MFA and enabled services. Each fact's tone is `subjectTone` of its rule (`time.ntp`, `security.*`) if any;
    - certificates table;
    - the title counts security findings (unchanged key);
  - **replication:** tiles for healthy contexts (`ok` when all are healthy, else `red`) and total contexts (`primary`), plus the table;
  - **attention:**
    - findings table, sheet `Attention`;
    - the rule legend as a second table with headers `health.attention.col.rule` and `health.attention.legend`, one row per rule present (label, condition). It is not one long line.
- **Tests:**
  - for each, `view.text` is empty;
  - hardware on facts with `diskStates: { total: 240 }` has no fact whose value contains `n/a` for failed;
  - errors on rich: no tile is `ok` unless a finding rule backs it;
  - minimal fixture is clean.
- **Commit:** `refactor(views): health slides as pure views`.

---

### Task 7: Web view components (parallel with T2–T4; needs only T1 types)

**Files:**
- Create in `src/components/view/`:
  - `tone.ts`;
  - each with a `.test.tsx`: `Tile.tsx`, `DataTable.tsx`, `Chart.tsx`, `ViewSection.tsx`.
- Modify: `src/index.css` (add `--color-green: #2e8b57; --color-ice: #cadcfc;` only)

**Interfaces:**
- **Consumes:** T1 types.
- **Produces:**
  - `TONE_VAR: Record<Tone, string>` in `tone.ts`:
    - ok → `var(--color-green)`, orange → `var(--color-orange)`, red → `var(--color-red)`;
    - unknown → `var(--color-grey)`, primary → `var(--color-navy)`, accent → `var(--color-teal)`, muted → `var(--color-ice)`.
    - It is the only tone map on the web. Tile, DataTable and Chart apply it with `style` (`color`, `borderColor`, `backgroundColor`, `fill`, `stroke`).
  - `<ViewSection view={View} />` renders a `<section id={view.id} className="break-inside-avoid">` with:
    - `<h2>` title, then subtitle;
    - tiles grid (an `<a href={'#'+link}>` when linked);
    - charts, tables and a facts `<dl>`;
    - text `<p>` and notes `<p class="text-sm italic">`.
    - When `view.kind === 'annex'`, the body is wrapped in `<details>`, and `<summary>` holds the title in place of the `<h2>`, so the title shows once.
- **Chart:** `<Chart chart={Chart} />` renders a hand-written SVG with `viewBox="0 0 400 240"`, `role="img"` and `aria-label` = first series name or slice labels.
  - **doughnut:** arcs from cumulative angles; a legend list under it.
  - **bar:** horizontal or vertical rects scaled to max, in the given category order (first on top or left); per-point `tones` when present; category labels; value labels.
  - **line:** polyline per series, `stroke-dasharray="6 4"` when `dashed`; at most 12 x labels.
  - Each kind is about 40 lines, as pure functions computing coordinates (`arcPath`, `scale`) plus JSX.
- **DataTable:**
  - shows all rows (no truncation on web) and full cell text (no clip);
  - the first-cell tone is a fill from `TONE_VAR`;
  - wraps in `overflow-x-auto`.

- [ ] **Step 1: Failing tests** (Testing Library):
  - a doughnut with 3 slices renders 3 `<path>`;
  - a dashed series has `stroke-dasharray`;
  - a horizontal bar's first category label is the topmost (smallest `y`);
  - a 40-row table renders 40 `<tr>` in `tbody`;
  - a 200-char cell is rendered in full;
  - a linked tile is an `<a href="#s0-cyber">`;
  - an `unknown` tile's style has no `--color-green`;
  - `ViewSection` renders `id`, title and facts `<dt>`/`<dd>`;
  - an annex `View` (hand-built, kind `'annex'`) renders a `<details>` whose `<summary>` is the title, and the title text appears exactly once.
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3:** implement.
- [ ] **Step 4:** `npx vitest run src/components/view`, typecheck, biome. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): view components with SVG charts`.

---

### Task 5: Summary, title and fleet views, and `buildViews` drives the deck

**Files:**
- Create: `src/engines/views/summary.ts`, `src/engines/views/fleet.ts`, `src/engines/views/build.ts`, plus tests
- Modify:
  - `src/engines/export/pptx/build.ts`: `buildDeck` becomes `views.forEach((v) => renderView(pptx, v, slideOf, t))`, with `views = buildViews(input, t)`; `ADDERS` and `Add` go;
  - `src/engines/export/pptx/build.test.ts`:
    - rewrite the slide counts (1 system: 15, + annex);
    - rewrite the link test: the summary is at slide 2 for 1 system, and at 4 and 18 for 2 systems; use `slideOf`, not `detailOffset`;
  - `src/engines/views/keys.ts` (delete `detailOffset`);
  - `src/engines/export/pptx/layout.ts`, `layout.test.ts`: delete `addMessageSlide` and `levelColor`, and their test cases. Keep `addStatusTile`, `addFootnote`, `addBadge` (still used by `slides/annex.ts` until T6) and `LAYOUT_B`;
  - `src/i18n/{en,fr}/fleet.json`: delete `fleet.subtitle`, add the keys below.
- Delete: `slides/summary.ts`, `slides/fleet.ts`, their tests (port assertions)

**Interfaces:**
- **Consumes:** T1–T4 builders.
- **Produces:** `buildViews(input: DeckInput, t: Translate): View[]`. It builds the ctx itself (`{ t, fmt: makeFmt(input.lang, t), lang: input.lang, now: input.now }`), the only place that does. The views come in this order:
  - `titleView`;
  - when `input.systems.length > 1`, `fleetView` and `fleetAttentionView`;
  - per system i, `summaryView` then the 13 `DETAIL_KEYS` builders in order, from one `DETAIL_VIEWS: Record<DetailKey, ViewBuilder>`;
  - then, when `input.annex`, per system `annexViews(sys, ctx, i)` (T6). Until T6 lands, call a local `annexViews` stub returning `[]`; T6 replaces it;
  - finally `views.map((v) => ({ ...v, tables: v.tables.map((x) => dropEmptyColumns(x, t('common.notAvailable'))) }))`, the one place that drops all-n/a columns.
- **Also produces:** `slideOf = (id) => index of id in views + 1`.
- **i18n keys added here** (`fleet.json`, en / fr):
  - `fleet.tile.status`: `"Overall status"` / `"Statut global"`;
  - `fleet.tile.red`: `"Critical findings"` / `"Constats critiques"`;
  - `fleet.tile.orange`: `"Warning findings"` / `"Avertissements"`;
  - `fleet.tile.period`: `"Period"` / `"Période"`;
  - `fleet.col.file`: `"File"` / `"Fichier"`;
  - `fleet.col.reason`: `"Reason"` / `"Raison"`.

- **titleView:**
  - title `t('fleet.titleSlide')` (existing key);
  - subtitle `[customer, date].filter(Boolean).join(' · ')`, so there is no leading separator without a customer;
  - tiles (counts via `countLevel`):
    - overall status: `statusWord` of the worst level over systems, tone = level;
    - red findings count, tone `red` if > 0 else `ok`;
    - orange findings count, tone `orange` if > 0 else `ok`;
    - period (`first → last` dates), `primary`;
    - systems count (`fleet.systems`), only when more than 1;
  - when `input.failedFiles.length`, a table titled `fleet.failedFiles` with headers `fleet.col.file`/`fleet.col.reason`, rows `[file, t('ui.failedReason.' + reason)]`. It is present with 1 system too, which replaces the fleet-slide text.
- **fleetView:** today's overview table, with the uptime column via `uptimeDays`. Failed files are no longer printed here (they are on `titleView`).
- **summaryView:**
  - the 6 tiles exactly as today's summary (including the retention-lock neutral rule from commit 088d3cf); each tile `link` is `s${i}-${detailKey}`;
  - top 3 findings go in a table with headers `health.attention.col.level`, `.rule`, `.subject`, `.value` (not loose text);
  - the estimated full date goes in `notes`.
- **Tests:**
  - **Rich single system:** 1 + 14 views and no `fleet` ids. With 2 systems, `fleet` and `fleetAttention` are present and there are 2 × 14 system views.
  - **Failed files:** 1 system plus `failedFiles: [{ file: 'x.txt', reason: 'not-asup' }]` gives a `titleView` table containing `x.txt`.
  - **Links:** every tile `link` is the id of some view in the list. For system 2, links start with `s1-`.
  - **Empty columns:** the rich `s0-mtree` table has no column whose every cell is `n/a`.
  - **fr/en:** the same ids in the same order. Flatten the keys of `resources.en` and assert no view string (title, subtitle, labels, values, headers, cells, notes, text) equals one of them.
  - `buildDeck` on the rich fixture with annex off gives 15 slides (`slideXml` length), and with 2 systems gives 3 + 28.
- **Commit:** `refactor(views): buildViews drives the deck; drop fleet slides for one system`.

---

### Task 6: Annex views (parallel with T8)

**Files:**
- Modify: `src/engines/parser/genericTable.ts` (+ test)
- Create: `src/engines/views/annex.ts` (+ test)
- Modify:
  - `src/engines/views/build.ts` (replace the stub);
  - `src/engines/export/pptx/build.test.ts` (annex slide count = views);
  - `src/engines/export/pptx/layout.ts`, `layout.test.ts` (delete `addBadge`);
  - `src/engines/export/pptx/primitives.ts` (delete `TABLE_MAX_ROWS` if unused);
  - `src/i18n/{en,fr}/annex.json` (keys below).
- Delete: `src/engines/export/pptx/slides/annex.ts` and its test (port assertions)
- Keep: `src/engines/export/annex.ts` (`planAnnex`, `freeLines`, `ANNEX`, `SLIDE_BODY`); the xlsx code is unchanged

**Interfaces:**
- **Produces** (both in `views/annex.ts`):
  - `parseKeyValues(lines: string[]): { pairs: [string, string][]; rest: string[] }`, exported for its test;
  - `annexViews(sys, ctx, sysIndex): View[]`:
    - one view per `planAnnex` entry, id `s${i}-annex-${n}`, kind `'annex'`, title `t('annex.title', { section })`, subtitle the hostname;
    - then one parser-warnings view, id `s${i}-annex-warnings`, kind `'annex'`, title `t('annex.warningsTitle')`. Its table has headers `annex.col.section`/`annex.col.message`, one row per `latest.warnings` entry (section or `''`, message). With no warnings, `text` is `[t('annex.noWarnings')]`.
- **i18n keys** (`annex.json`, en / fr):
  - add `annex.col.section`: `"Section"` / `"Section"`;
  - add `annex.col.message`: `"Message"` / `"Message"`;
  - delete `annex.cut` and `annex.cutCols`, now unused.

- [ ] **Step 1: Failing tests.**
  - **genericTable:** the `Filesys Compression` block from `src/test/fixtures/asup-rich.txt` (lines 38–46) parses with columns `['', 'Pre-Comp (GiB)', 'Post-Comp (GiB)', 'Global-Comp Factor', 'Local-Comp Factor', 'Total-Comp Factor (Reduction %)']`.
    - Rule: header lines are collected upward, up to `MAX_HEADER`, while non-blank. A line with only 1 cell is kept only if a line with 2 or more cells is above it in the block. Leading (top) lines with fewer than 2 cells are dropped.
    - Existing `parseTables` tests stay green.
    - New case: a 1-cell prose line directly above a 1-line header (no blank line between) does not join the column names.
    - The facts that look up columns by name stay unchanged on the rich fixture: `src/engines/facts/health.ts` (`col(name)`, `'Active tier'`, `'Battery'`, `'Status'`) and `src/engines/facts/lookup.ts`. Their existing tests (`src/engines/facts/*.test.ts`, `src/engines/analyze.test.ts`) must pass unchanged.
  - **parseKeyValues:**
    - `['A=1', 'B= x y', 'prose line', 'Since:   Aug 06', 'System availability    99.9%']` → pairs `[['A','1'],['B','x y']]`, and `rest` is the other 3 lines. Only runs of 2 or more consecutive matching lines count. Patterns: `^\s*([A-Z_][A-Z0-9_]*)=(.*)$` and `^\s*([^:]{1,40}):\s+(\S.*)$`.
    - A single isolated `Key: value` line stays in `rest`.
  - **annexViews on rich:**
    - the `GENERAL INFO` view has a `ViewTable` with headers `value.identity.field`/`value.identity.value` containing `HOSTNAME`;
    - no `view.text` line matches `/^\s*-{3,}\s*$/`;
    - tables with 2-line headers have no empty header row (some header non-empty);
    - the last view is `s0-annex-warnings`;
    - a section that does not fit has a `notes` line equal to `t('deck.badge.sheet', { sheet })`. A section that fits has no such note;
    - every annex table of an entry with `sheet` carries that `sheet`.
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3: Implement.** Per subsection:
  - title → `ViewTable.title` of its first table, or of the KV table. A subsection with neither keeps its title as the first `text` line of its block;
  - tables → `ViewTable` with `sheet: entry.sheet` (cells are clipped by the renderer);
  - `parseKeyValues(freeLines(sub))`: its pairs become a Field/Value table, and its `rest` minus dash-only lines becomes `text`;
  - all tables come first, then text. The view does not keep the interleaving of tables and text across subsections (accepted).
  - When `!entry.fits`, `text` is cut to `ANNEX.previewLines`, and `notes` gets `t('deck.badge.sheet', { sheet })` (existing key).
- [ ] **Step 4:** full `npx vitest run` (facts tests included), typecheck, biome. Then render `npm run deck -- src/test/fixtures/asup-rich.txt --out /tmp/x.pptx` and convert with `soffice --headless --convert-to pdf`. Check visually: no monospace, no empty header rows, the warnings slide is present.
- [ ] **Step 5: Commit** `feat(annex): key/value tables, multi-line headers, no raw dumps`.

---

### Task 8: Web page renders the views (parallel with T6)

**Files:**
- Modify:
  - `src/components/Dashboard.tsx`, `src/components/ExportPanel.tsx`, `src/components/DropZone.tsx`;
  - `src/App.tsx`: `print:hidden` on the compact-mode `<header>`; nothing else;
  - `src/i18n/{en,fr}/ui.json` (keys below).
- Delete:
  - `SystemTable.tsx`, `AttentionSummary.tsx`, `ParseWarnings.tsx` and their tests. The title, fleet, summary, attention and annex-warnings views replace them; port useful assertions to the view tests.
- Test: `src/components/Dashboard.test.tsx`

**Interfaces:**
- **Consumes:** `buildViews` (T5), `ViewSection` (T7), `useT`, and the store `deck`.
- **i18n keys** (`ui.json`, en / fr):
  - add `ui.drop.intro`: `"Turns Data Domain ASUP files into a customer deck and Excel workbook."` / `"Transforme les fichiers ASUP Data Domain en présentation client et classeur Excel."`;
  - add `ui.nav.title`: `"Systems"` / `"Systèmes"`;
  - delete `ui.warnings.*` (unused once `ParseWarnings` goes). Keep `ui.failedReason.*` (used by `titleView`).

- **Dashboard:**
  - `const views = useMemo(() => buildViews(deck, t), [deck, t])`.
  - A sticky side nav (`<nav aria-label={t('ui.nav.title')} className="print:hidden">`) has one link per system hostname to `#s${i}-summary`, plus `#fleet` when present. Summary tiles already link to the details, so the nav needs no detail labels.
  - Main content is `views.map(v => <ViewSection key={v.id} view={v} />)`. `ViewSection` handles annex `<details>` itself (T7).
  - `ExportPanel` stays under the views, wrapped in `print:hidden`.
- **ExportPanel:**
  - real buttons: `rounded bg-navy px-4 py-2 text-white`, and `disabled` while exporting;
  - a visible Customer input: `border border-grey rounded px-3 py-2`;
  - a labelled select and checkbox.
- **DropZone hero:**
  - adds one intro sentence `ui.drop.intro` above the existing privacy line;
  - the compact DropZone is inside the header, so it is hidden in print.
- **Tests:**
  - loading the rich fixture into the store renders a section with id `s0-summary` and 13 detail sections;
  - there is no `fleet` section for 1 system;
  - nav links point to existing section ids;
  - the nav and the export panel carry `print:hidden`;
  - Download buttons are `<button>` elements with an accessible name;
  - the Customer input has a label.
- **Verification:**
  - `npm run build` succeeds;
  - `npx vite preview` with the rich fixture loaded shows tiles, charts, tables and the annex `<details>` (after T6 merges). Check it in the browser, and print preview hides the controls.
- **Commit:** `feat(web): page mirrors the deck views`.

---

## After all tasks (controller)

- `npm outdated` is empty and `npm audit` is clean.
- Coverage is at least 75% (`npm run test:coverage`).
- LibreOffice renders the rich fixture: slides 1, 2, 5, 12, 13, 16, one annex slide and the warnings slide. No overflow, no loose text, no monospace.
- Final whole-branch review on the most capable model.
