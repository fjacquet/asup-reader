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

**Waves:** [T1] → [T2, T3, T4, T7] → [T5] → [T6, T8]

## Global Constraints

- **KISS, DRY, functional** (user directive):
  - View builders are pure `(sys, ctx) => View`: no mutation of inputs, no classes, no I/O.
  - Renderers compute no business value.
- Colors in views are semantic `Tone`s, never hex. Each renderer maps them.
- An unknown value is never stated as fact or shown green. `tone: 'unknown'` means grey.
- No ASUP content leaves the browser. No new runtime dependency. No chart library.
- `private/` holds real customer ASUPs:
  - never read it, never stage it, never `git add .` or `-A`;
  - tests use `src/test/fixtures/asup-rich.txt` and `asup-minimal.txt` only.
- The fr and en i18n files keep the same keys (`src/i18n/index.test.ts` enforces this). New copy goes in both.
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
   - tile links point to the right slide and anchor for system 2.
   Owner: T5.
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
export interface Series { name: string; values: number[]; tone: Tone; dashed?: boolean }
export type Chart =
  | { kind: 'doughnut'; slices: { label: string; value: number; tone: Tone }[]; percent?: boolean }
  | { kind: 'bar'; horizontal: boolean; categories: string[]; series: Series[]; axis?: string }
  | { kind: 'line'; categories: string[]; series: Series[]; axis?: string }   // thresholds = dashed series
export type ViewKind = 'title' | 'fleet' | 'fleetAttention' | 'summary' | DetailKey | 'annex'
export interface View {
  id: string            // unique in the deck, also the web anchor: 'title', 'fleet', 's0-summary', 's0-cyber', 's0-annex-3'
  kind: ViewKind
  title: string         // full message title, host included ("host — 58.0% used")
  subtitle?: string
  tiles: Tile[]; charts: Chart[]; tables: ViewTable[]; facts: Fact[]
  text: string[]        // short free paragraph (annex only); rendered proportional, never mono
  notes: string[]       // footnotes ("Full history: see Excel…")
  badge?: string        // annex: "Continued in Excel tab …"
}
export type ViewBuilder = (sys: SystemDeckData, ctx: SlideCtx, sysIndex: number) => View
```

`DetailKey` and `DETAIL_KEYS` move from `pptx/detail.ts` to `src/engines/views/keys.ts`, and `pptx/detail.ts` is deleted. The keys and their order stay the same.

---

### Task 1: View types, helpers, generic pptx renderer

**Files:**
- Create: `src/engines/views/types.ts` (the model above), `src/engines/views/keys.ts`, `src/engines/views/helpers.ts`, `src/engines/views/helpers.test.ts`
- Create: `src/engines/export/pptx/render.ts`, `src/engines/export/pptx/render.test.ts`
- Modify: `src/engines/export/pptx/theme.ts` (add `TONE_COLOR`), the importers of `detail.ts` and of `worstLevel`
- Delete: `src/engines/export/pptx/detail.ts`

**Interfaces:**
- **Produces** (in `helpers.ts`):
  - `worstLevel(findings: Finding[]): Level` (moved from `primitives.ts`; update every importer);
  - `levelOf(findings: Finding[], rule: RegExp, known: boolean): Tone` (`'unknown'` when `!known`);
  - `na(t, v: string | number | undefined): string`;
  - `yn(t, v: boolean | undefined): string`;
  - `dropEmptyColumns(table: ViewTable, na: string): ViewTable`, which removes columns whose every row cell is `''` or `na`;
  - `emptyView(id, kind, title): View` (all arrays empty).
- **Produces:**
  - `TONE_COLOR: Record<Tone, string>` in `theme.ts`:
    - ok → green, orange → orange, red → red, unknown → grey;
    - primary → navy, accent → teal, muted → ice.
  - `renderView(pptx: PptxGenJS, view: View, slideOf: (id: string) => number | undefined, t: Translate): void` in `render.ts`. It needs `t` only for the truncation note (`common.truncated` with `{ shown, total, sheet }`).

- [ ] **Step 1: Write failing tests**

`helpers.test.ts`:
- `dropEmptyColumns` drops a column that is all `'n/a'` and keeps its header alignment;
- `worstLevel([])` is `'ok'`;
- `levelOf(…, false)` is `'unknown'`.

`render.test.ts` (use `slideXml` from `src/test/deck.ts`):
- `'renders title, tiles, chart and table in layout B'`: a view with 3 tiles, 1 bar chart, 1 table. The XML contains the title, every tile value and the table header; there is exactly one `<c:chart`.
- `'full-width table when there is no chart'`: the table frame `cx` is greater than 10in in EMU (`> 9144000`).
- `'facts render as a Field/Value table, not loose text'`: facts `[{label:'TLS', value:'TLSv1.2'}]` produce an `a:tbl` containing `TLS`.
- `'tile value is not a hyperlink'`: a tile with `link` resolves to slide 5. Exactly one `hlinksldjump` sits on the tile frame, and no `<a:hlinkClick` appears inside the value text run.
- `'truncation note sits under the last shown row'`: a table with 40 rows prints the `common.truncated` text. The note `y` is at least the table `y` plus (shown rows + 1) × the row height used.
- `'clips long cells at ANNEX.cellMax'`.
- `'renders annex text as proportional font'`: the text runs use `FONT`, never `Courier` or `Consolas`.

- [ ] **Step 2:** `npx vitest run src/engines/views src/engines/export/pptx/render.test.ts`. Expected: FAIL (modules missing).

- [ ] **Step 3: Implement.**

`renderView` reuses `addTitledSlide`, `addStatusTile` (link on the shape only), `addTable` and `addBadge`.

Layout:
- Title bar.
- Subtitle, when present.
- Tiles row at `y=1.3` (height 1.0, up to 4 across).
- Body starts below the tiles.
- If `charts.length`, they stack in `LAYOUT_B.chart`'s box, which is split vertically when there are 2.
- Tables, then the facts as a 2-column table (no header row; label column bold), stack in the right column. They go full width when there is no chart.
- Rows shown per table = `min(rows, floor(remaining height / rowH) - 1)`.
- The truncation note goes right under the shown rows: `t('common.truncated', { shown, total, sheet })`.
- `text` renders at 11pt in `FONT`.
- `notes` go in `addFootnote`.
- `badge` goes in `addBadge` at the bottom left.
- Chart mapping: `doughnut` → `ChartType.doughnut` (holeSize 55, legend bottom); `bar` → `ChartType.bar` with `barDir` `bar`/`col`; `line` → `ChartType.line`. A `dashed` series uses `lineDash: 'dash'` and no markers.

- [ ] **Step 4:** run the tests, `npm run typecheck`, then the whole `npx vitest run`. Expected: PASS. No existing slide changes yet.

- [ ] **Step 5: Commit** `feat(views): view model, helpers and generic pptx renderer`.

---

### Task 2: Value views (identity, value, mtree, cyber)

**Files:**
- Create: `src/engines/views/value.ts`, `src/engines/views/value.test.ts`
- Modify: `src/engines/export/pptx/build.ts` (these 4 `ADDERS` entries only)
- Delete: `src/engines/export/pptx/slides/value.ts`, `value.test.ts`. Move each existing assertion that still applies into `views/value.test.ts`, on view data.

**Interfaces:**
- **Consumes:** the T1 model and helpers.
- **Produces:** `identityView`, `valueView`, `mtreeView`, `cyberView`: `ViewBuilder`, with ids `s${i}-identity` etc.
- **In `build.ts`:** each of the 4 entries becomes `(pptx, sys, ctx, i) => renderView(pptx, identityView(sys, ctx, i), () => undefined, ctx.t)`. The `Add` type gains the `i` parameter. Pass `i` from the system loop.

- [ ] **Step 1: Write failing tests** on `richSystem()` and `minimalSystem()`.
  - **Identity:**
    - tiles are availability plus uptime;
    - the uptime tile value is `"308 days"`-style: it matches `/^\d+ /`, comes from `up N days` in `identity.uptime`, and is `n/a` when there is no match;
    - the raw uptime string never appears in a tile.
  - **MTree:**
    - the title is `t('deck.title.mtree', …)`. Change the en copy to `"{{count}} MTrees"` and add `"{{count}} MTrees, {{flagged}} flagged"`; use the second only when flagged > 0 (fr: `"{{count}} MTrees"` / `"{{count}} MTrees, {{flagged}} signalés"`);
    - the `Pre-comp` column is dropped when it is all n/a (`dropEmptyColumns`).
  - **Cyber:**
    - doughnut slices are locked → `primary`, unlocked → `muted`;
    - no `red`/`orange`/`ok` tone anywhere in the view, since retention lock is a fact;
    - encryption is a `Fact`, not a note.
  - **Value:** chart categories are Pre-comp and Post-comp; the factor table keeps rows.
  - **All four:** on the minimal fixture, `JSON.stringify(view)` has no `undefined` or `NaN`.
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3:** implement by porting the logic of `slides/value.ts`. Content stays as today except the fixes above.
- [ ] **Step 4:** `npx vitest run`, typecheck, biome. Expected: PASS. `build.test.ts` still finds 14 slides per system.
- [ ] **Step 5: Commit** `refactor(views): value slides as pure views`.

---

### Task 3: Capacity views (capacityNow, capacityTrend, perf, diskPerf)

Same shape as Task 2, for `slides/capacity.ts`, producing `src/engines/views/capacity.ts`.

- **Builders:** `capacityNowView`, `capacityTrendView`, `perfView`, `diskPerfView`.
- **capacityNow:**
  - doughnut slices are used (tone from `THRESHOLDS`: `ok`/`orange`/`red`), cleanable `orange` and free `muted`;
  - the table is metric/value as today.
- **capacityTrend:**
  - a line chart whose used series is `accent`;
  - the 80% and 90% thresholds are `dashed` series with tones `orange`/`red`;
  - projection rows go in a table;
  - a note points to the Excel sheet.
- **perf:**
  - 2 line charts (MB/s, ops/s);
  - category labels are short `MM-DD HH:mm`, from `ts.slice(5, 16).replace('T', ' ')`. Test: no category label contains `T` followed by a digit, or a 4-digit year;
  - a peak/average table.
- **diskPerf:** a horizontal bar chart of the top 12 by latency, plus the table (truncated, sheet `Disks`).
- **Tests:**
  - rich and minimal fixtures, plus the perf label test above;
  - `capacityTrendView` on `minimalSystem()` has no chart and no `NaN`.
- **Commit:** `refactor(views): capacity and perf slides as pure views`.

---

### Task 4: Health views (replication, errors, hardware, security, attention)

Same shape, for `slides/health.ts`, producing `src/engines/views/health.ts`.

- **No loose text lines** (spec goal 4). The old `lines(...)` helper calls become:
  - **errors:** tiles for active alerts, alerts in history, reboots, crashes since boot (tone `orange` if more than 0 per the `stability.crash` finding, else `ok`; `unknown` when undefined), plus the alerts table;
  - **hardware:**
    - doughnut in use/spare;
    - facts for disks total, failed (omit the fact when `failed` is undefined; never print "n/a failed"), NVRAM errors and batteries;
    - enclosures and ports tables;
  - **security:**
    - facts for NTP, TLS version, MFA and enabled services, each with the tone of its finding if any;
    - certificates table;
    - the title counts security findings (unchanged key);
  - **replication:** tiles for contexts healthy (`ok`/`red`) and total, plus the table;
  - **attention:** findings table, with the rule legend in `notes` and sheet `Attention`.
- **Tests:**
  - for each, `view.text` is empty;
  - hardware on facts with `diskStates: { total: 240 }` has no fact whose value contains `n/a` for failed;
  - minimal fixture is clean.
- **Commit:** `refactor(views): health slides as pure views`.

---

### Task 7: Web view components (parallel with T2–T4; needs only T1 types)

**Files:**
- Create in `src/components/view/`, each with a `.test.tsx`: `Tile.tsx`, `DataTable.tsx`, `Chart.tsx`, `ViewSection.tsx`
- Modify: `src/index.css` (add `--color-green: #2e8b57; --color-ice: #cadcfc;` and an `@media print` block: hide header, drop zone and export panel; `break-inside: avoid` on sections; white background)

**Interfaces:**
- **Consumes:** T1 types.
- **Produces:** `<ViewSection view={View} />`, which renders a `<section id={view.id}>` with:
  - `<h2>` title, then subtitle;
  - tiles grid (an `<a href={'#'+link}>` when linked);
  - charts, tables and a facts `<dl>`;
  - text `<p>`, notes `<p class="text-sm italic">`, and badge.
- **Tone classes:** one map `TONE_CLASS: Record<Tone, string>` in `Tile.tsx` (ok → `text-green border-green` …, unknown → grey).
- **Chart:** `<Chart chart={Chart} />` renders a hand-written SVG with `viewBox="0 0 400 240"`, `role="img"` and `aria-label` = first series name or slice labels.
  - **doughnut:** arcs from cumulative angles; a legend list under it.
  - **bar:** horizontal or vertical rects scaled to max; category labels; value labels.
  - **line:** polyline per series, `stroke-dasharray="6 4"` when `dashed`; at most 12 x labels.
  - Each kind is about 40 lines, as pure functions computing coordinates (`arcPath`, `scale`) plus JSX.
- **DataTable:**
  - shows all rows (no truncation on web) and full cell text (no clip);
  - the first-cell tone uses a fill class;
  - wraps in `overflow-x-auto`.

- [ ] **Step 1: Failing tests** (Testing Library):
  - a doughnut with 3 slices renders 3 `<path>`;
  - a dashed series has `stroke-dasharray`;
  - a 40-row table renders 40 `<tr>` in `tbody`;
  - a 200-char cell is rendered in full;
  - a linked tile is an `<a href="#s0-cyber">`;
  - an `unknown` tile has no green class;
  - `ViewSection` renders `id`, title and facts `<dt>`/`<dd>`.
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3:** implement.
- [ ] **Step 4:** `npx vitest run src/components/view`, typecheck, biome. Expected: PASS.
- [ ] **Step 5: Commit** `feat(web): view components with SVG charts`.

---

### Task 5: Summary, title and fleet views, and `buildViews` drives the deck

**Files:**
- Create: `src/engines/views/summary.ts`, `src/engines/views/fleet.ts`, `src/engines/views/build.ts`, plus tests
- Modify: `src/engines/export/pptx/build.ts`: `buildDeck` becomes `views.forEach((v) => renderView(pptx, v, slideOf, t))`
- Delete: `slides/summary.ts`, `slides/fleet.ts`, their tests (port assertions), and the now-unused helpers in `layout.ts`/`primitives.ts`

**Interfaces:**
- **Consumes:** T1–T4 builders.
- **Produces:** `buildViews(input: DeckInput, ctx: SlideCtx): View[]`, in this order:
  - `titleView`;
  - when `input.systems.length > 1`, `fleetView` and `fleetAttentionView`;
  - per system i, `summaryView` then the 13 `DETAIL_KEYS` builders in order;
  - then, when `input.annex`, per system `annexViews(sys, ctx, i)` (T6). Until T6 lands, call a local `annexViews` stub returning `[]`; T6 replaces it.
- **Also produces:** `slideOf = (id) => index of id in views + 1`.

- **titleView:**
  - title `t('deck.cover.title')` (existing key);
  - subtitle `customer · date`, with no leading dash when there is no customer;
  - tiles: overall status (worst level over systems, tone = level), red findings count, orange findings count, period (`first → last` dates), systems count only when more than 1.
- **summaryView:** the 6 tiles exactly as today's summary (including the retention-lock neutral rule from commit 088d3cf); each tile `link` is `s${i}-${detailKey}`. Top 3 findings go in a table with columns Level, Rule and Subject/value (not loose text); the estimated full date goes in `notes`.
- **Tests:**
  - **Rich single system:** 1 + 14 views and no `fleet` ids. With 2 systems, `fleet` and `fleetAttention` are present and there are 2 × 14 system views.
  - **Links:** every tile `link` is the id of some view in the list. For system 2, links start with `s1-`.
  - **fr/en:** the same ids in the same order. No view string matches `/\b[a-z]+\.[a-zA-Z.]+\b/` as a raw key, with a whitelist for hostnames and versions; the simplest check is no string equal to an i18n key path that exists in `resources.en`.
  - `buildDeck` on the rich fixture with annex off gives 15 slides (`slideXml` length), and with 2 systems gives 3 + 28.
- **Commit:** `refactor(views): buildViews drives the deck; drop fleet slides for one system`.

---

### Task 6: Annex views (parallel with T8)

**Files:**
- Modify: `src/engines/parser/genericTable.ts` (+ test)
- Create: `src/engines/parser/keyValues.ts` (+ test), `src/engines/views/annex.ts` (+ test)
- Modify: `src/engines/views/build.ts` (replace the stub)
- Delete: `src/engines/export/pptx/slides/annex.ts` and its test (port assertions)
- Keep: `src/engines/export/annex.ts` (`planAnnex`, `freeLines`, `ANNEX`, `SLIDE_BODY`); the xlsx code is unchanged

**Interfaces:**
- **Produces:**
  - `parseKeyValues(lines: string[]): { pairs: [string, string][]; used: Set<number> }`;
  - `annexViews(sys, ctx, sysIndex): View[]`, one per `planAnnex` entry, id `s${i}-annex-${n}`, kind `'annex'`.

- [ ] **Step 1: Failing tests.**
  - **genericTable:** the `Filesys Compression` block from `src/test/fixtures/asup-rich.txt` (lines 38–46) parses with columns `['', 'Pre-Comp (GiB)', 'Post-Comp (GiB)', 'Global-Comp Factor', 'Local-Comp Factor', 'Total-Comp Factor (Reduction %)']`.
    - Rule: header lines are collected upward, up to `MAX_HEADER`, while non-blank. A line with only 1 cell is kept only if a line with 2 or more cells is above it in the block. Leading (top) lines with fewer than 2 cells are dropped.
    - Existing `parseTables` tests stay green.
  - **keyValues:**
    - `['A=1', 'B= x y', 'prose line', 'Since:   Aug 06', 'System availability    99.9%']` → pairs `[['A','1'],['B','x y']]`. Only runs of 2 or more consecutive matching lines count. Patterns: `^\s*([A-Z_][A-Z0-9_]*)=(.*)$` and `^\s*([^:]{1,40}):\s+(\S.*)$`.
    - A single isolated `Key: value` line stays text.
  - **annexViews on rich:**
    - the `GENERAL INFO` view has a Field/Value `ViewTable` containing `HOSTNAME`;
    - no `view.text` line matches `/^\s*-{3,}\s*$/`;
    - tables with 2-line headers have no empty header row (some header non-empty);
    - the `sheet` badge is set when `entry.sheet` is.
- [ ] **Step 2:** run, expect FAIL.
- [ ] **Step 3: Implement.** Per subsection:
  - title → `ViewTable.title` of its first table, or of the KV table;
  - tables → `ViewTable` (cells already clipped by the renderer);
  - `freeLines(sub)` minus KV lines and dash-only lines → `text`.
  - When `!entry.fits`, `text` is cut to `ANNEX.previewLines` and the badge says `t('annex.continued', { sheet })` (existing key).
- [ ] **Step 4:** full `npx vitest run`, typecheck, biome. Then render `npm run deck -- src/test/fixtures/asup-rich.txt --out /tmp/x.pptx` and convert with `soffice --headless --convert-to pdf`. Check visually: no monospace, no empty header rows.
- [ ] **Step 5: Commit** `feat(annex): key/value tables, multi-line headers, no raw dumps`.

---

### Task 8: Web page renders the views (parallel with T6)

**Files:**
- Modify: `src/components/Dashboard.tsx`, `src/components/ExportPanel.tsx`, `src/components/DropZone.tsx`, `src/App.tsx`, `src/i18n/{en,fr}/ui.json`
- Delete: `SystemTable.tsx`, `AttentionSummary.tsx` and their tests (the fleet, summary and attention views replace them; port useful assertions)
- Test: `src/components/Dashboard.test.tsx`

**Interfaces:**
- **Consumes:** `buildViews` (T5), `ViewSection` (T7), `makeFmt`, `useT`, and the store `deck`.

- **Dashboard:**
  - `const views = useMemo(() => buildViews(deck, { t, fmt: makeFmt(deck.lang, t), lang: deck.lang, now: deck.now }), [deck, t])`.
  - A sticky side nav (`<nav>`) lists the system hostnames, each with its summary and detail anchors.
  - Main content is `views.map(v => <ViewSection key={v.id} view={v} />)`. Annex views are wrapped in `<details><summary>{v.title}</summary>…</details>`.
  - `ParseWarnings` and `ExportPanel` stay, under the views.
- **ExportPanel:**
  - real buttons: `rounded bg-navy px-4 py-2 text-white`, and `disabled` while exporting;
  - a visible Customer input: `border border-grey rounded px-3 py-2`;
  - a labelled select and checkbox.
- **DropZone hero:** adds one intro sentence `ui.drop.intro` ("Turns Data Domain ASUP files into a customer deck and Excel workbook.", fr "Transforme les fichiers ASUP Data Domain en présentation client et classeur Excel.") above the existing privacy line.
- **Tests:**
  - loading the rich fixture into the store renders a section with id `s0-summary` and 13 detail sections;
  - there is no `fleet` section for 1 system;
  - nav links match section ids;
  - Download buttons are `<button>` elements with an accessible name;
  - the Customer input has a label.
- **Verification:**
  - `npm run build` succeeds;
  - `npx vite preview` with the rich fixture loaded shows tiles, charts and tables. Check it in the browser, and print preview hides the controls.
- **Commit:** `feat(web): page mirrors the deck views`.

---

## After all tasks (controller)

- `npm outdated` is empty and `npm audit` is clean.
- Coverage is at least 75% (`npm run test:coverage`).
- LibreOffice renders the rich fixture: slides 1, 2, 5, 12, 13, 16 and one annex slide. No overflow, no loose text, no monospace.
- Final whole-branch review on the most capable model.
