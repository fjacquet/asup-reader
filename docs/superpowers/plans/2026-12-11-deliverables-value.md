# Deliverables value redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give the customer deck a per-system summary slide, one "chart left / table right" layout with message titles, a professional (non-monospace) annex, and a more explorable Excel workbook, without removing any information.

**Architecture:** Rendering-only change in `src/engines/export/` plus i18n strings. Shared layout primitives (new `pptx/layout.ts`, small extensions to `pptx/primitives.ts`) are built first with every new i18n key; the summary slide, the four slide modules, the fleet slides, the annex and the workbook then change in disjoint files. `planAnnex` carries each section's `subsections` so deck annex and workbook raw tabs share one plan.

**Tech Stack:** TypeScript strict, pptxgenjs 4.0.1, xlsx (SheetJS CE) 0.20.3, i18next via `createT`, Vitest. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-11-deliverables-value-design.md` (authority). Project rules: `CLAUDE.md` (strict TS, `import type`, Biome single quotes / no semicolons / 100 cols, tests next to source, aliases `@/`, `@engines/`, `@utils/`).

## Global Constraints

- Only rendering (`src/engines/export/`) and i18n strings change. No change to parse / facts / analytics / findings logic. No new UI, no new export option.
- No new dependency. pptxgenjs 4.0.1 and xlsx 0.20.3 stay. `npm outdated` empty and `npm audit` clean before PR (Task 9).
- pptxgenjs internal link: `hyperlink: { slide: n }` on text/shape (n = 1-based slide number). Check chart option names (`doughnut`, `lineDash`, `holeSize`) in `node_modules/pptxgenjs/types/index.d.ts` before use.
- SheetJS CE: `ws['!cols'] = [{ wch }]` widths (write with `cellStyles: true`), `ws['!autofilter'] = { ref }`. No cell styles, no freeze panes, no fills/bold in Excel.
- Theme stays: `THEME` palette, `FONT = 'Calibri'`, 13.333 x 7.5 in. `MONO` / `Courier New` must not be used anywhere in the deck; remove the `MONO` constant (Task 7).
- Tile colour = worst level of findings whose `ruleId` matches; no finding = green; no underlying data = grey with "n/a" (spec mapping: Capacity `capacity.used|projection|license`; Compression `reduction.mtree`; Alerts all findings; Hardware `disk.*`, `hardware.nvram`, `network.*`; Replication `replication.*` (no contexts = grey "none configured"); Security `security.*`, `time.ntp`). Tiles always shown (fixed grid of 6).
- Each detail `add*Slide` adds exactly one slide (before any early return). Per system: 1 summary + 13 details = 14 slides. Summary links target `summarySlideNumber + 1 + k`.
- Coloured status in tables reuses `addTable` `colors` (fill on first cell, white bold) and keeps the status word in a cell.
- Trend reference lines: two constant dashed line series at `THRESHOLDS.usedPctOrange` / `usedPctRed` percent of size (TiB), orange / red. No shape overlays.
- Message title when a value is unknown falls back to the topic title. Truncation notes (`common.truncated`) stay and show the remaining count.
- `Systems.status` in Excel is the translated word (OK / Attention / Critique). Excel tab names stay untranslated. Autofilter on fixed data tabs incl. `Failed files`; none on raw annex tabs; widths on all tabs.
- Strings in both `fr` and `en`; `src/i18n/index.test.ts` enforces identical key sets.
- Tests use only `src/test/fixtures/asup-rich.txt` and `asup-minimal.txt` (via `richSystem()` / `minimalSystem()` in `src/test/deck.ts`). NEVER read, list or reference anything under `private/`.
- Branch: `feat/deliverables-value` from `main`. Commits: stage explicit paths only (never `git add .` / `-A`); write the message to `"$(git rev-parse --git-dir)/COMMIT_MSG"` and run `git commit -F "$(git rev-parse --git-dir)/COMMIT_MSG"`; the message ends with these two lines:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_0148C11Xh11ijjNoMLbuCWUS
  ```
- Verification per task: `npm run typecheck`, `npm run lint`, `npm run test:run` (coverage gate 75% via `npm run test:coverage` in Task 9).

## Review Focus

1. `asup-minimal` system (little data, no perf/MTrees/projection): summary tiles grey with "n/a", no `undefined`/`NaN` text in any slide, slide count still 14 (Tasks 2-5).
2. Two systems in one deck (rich + minimal): each summary's links point into its own block, not the first system's (Task 2 test).
3. Long hostname or long message title: title is clipped, never overflows the band (Task 1 test).
4. Annex subsection whose lines mix a table and free text, or cells containing `&`, `<`, quotes: free lines kept once, XML stays valid (Task 7 tests).
5. Workbook: header-only tab (no rows) and ragged annex tables: valid `!autofilter` ref / `!cols`, file reads back (Task 8 tests).

## Parallelism

Task 1 first and alone: it adds the shared layout code and ALL new i18n keys (fr + en + `index.ts` registration), so later tasks never edit `src/i18n/**`. If a later task finds a missing key it reports it instead of editing the JSON. After Task 1, tasks 2, 3, 4, 5, 6, 7 touch disjoint files and can run in parallel (separate worktrees; remove each worktree/branch right after cherry-pick). Task 8 needs Task 7 (`AnnexEntry.subsections`). Task 9 last.

| Task | Files owned |
|---|---|
| 2 | `pptx/slides/summary.ts`, `pptx/detail.ts`, `pptx/build.ts`, `pptx/build.test.ts`, `test/deck.ts` |
| 3 | `pptx/slides/value.ts` (+test) |
| 4 | `pptx/slides/capacity.ts` (+test) |
| 5 | `pptx/slides/health.ts` (+test) |
| 6 | `pptx/slides/fleet.ts` (+test) |
| 7 | `export/annex.ts`, `pptx/slides/annex.ts`, `pptx/theme.ts` (+tests) |
| 8 | `xlsx/build.ts` (+test) |

---

### Task 1: Layout primitives and i18n keys

**Files:**
- Create: `src/engines/export/pptx/layout.ts`, `src/engines/export/pptx/layout.test.ts`, `src/i18n/fr/deck.json`, `src/i18n/en/deck.json`
- Modify: `src/i18n/index.ts` (register `deck` domain), `src/engines/export/pptx/primitives.ts`, `src/engines/export/pptx/primitives.test.ts`, `src/engines/export/pptx/theme.ts` (add `ZEBRA`, `statusColor` helpers only; do NOT remove `MONO` yet)

**Interfaces:**
- Produces in `theme.ts`: `export const ZEBRA = 'EEF2FB'` (light tint of `THEME.ice`).
- Produces in `layout.ts`:
  - `export const LAYOUT_B = { chart: { x: 0.5, y: 1.3, w: 6.7, h: 5.2 }, table: { x: 7.4, y: 1.3, w: 5.43 }, footnoteY: 6.85 } as const`
  - `export const messageTitle = (host: string, message: string): string` returns `${host} — ${message}` clipped to 90 chars with `…`.
  - `export function addMessageSlide(pptx, host: string, message: string | undefined, topic: string): PptxGenJS.Slide` (uses `addTitledSlide`; `message ?? topic`).
  - `export function addStatusTile(slide, o: { x; y; w; h; color: string; value: string; label: string; link?: number }): void` (coloured bar left/top, big number, small label; `hyperlink: { slide: link }` on the tile shape and the value text when `link` set).
  - `export function addBadge(slide, o: { x; y; w; text: string; color?: string; link?: number }): void` (pill: rounded rect + text, default `THEME.teal`).
  - `export function addFootnote(slide, text: string): void` (italic grey 11pt at `LAYOUT_B.footnoteY`).
  - `export const statusWord = (t: Translate, level: FindingLevel | 'ok'): string` returns `t('deck.status.<level>')`.
  - `export const levelColor = (level: FindingLevel | 'ok' | undefined): string` returns `LEVEL_COLOR[level]`, or `THEME.grey` for `undefined`.
- Modifies `addTable` opts (backward compatible): `x?: number` (default 0.5), `w?: number` (default `SLIDE_W - 1`), `fontSize?: number` (default 11), `zebra?: boolean` (default true: odd body rows filled `ZEBRA`; status-coloured first cells keep their fill), `noteY?: number`.
- i18n `deck` domain (identical key names in fr and en; wording is yours, spec examples as guide):
  - `deck.status.{ok,orange,red}` = OK / Attention / Critique; `deck.status.unknown` = n/d.
  - `deck.summary.{title ("{{host}} — {{status}}"), subtitle ("{{model}} · DD OS {{ddos}} · ASUP {{date}}"), tile.{capacity,compression,alerts,hardware,replication,security}, value.{alerts ("{{red}} / {{orange}}"), disks ("{{failed}} / {{total}}"), contexts ("{{error}} / {{total}}"), locks ("{{locked}} / {{total}}")}, noneConfigured, fullBy ("{{date}}"), topFindings, noFindings, encryption ("{{state}}")}`.
  - `deck.title.{identity ("{{model}}, DD OS {{ddos}}"), value ("{{factor}}"), mtree ("{{count}} MTrees, {{flagged}}"), cyber ("{{locked}} / {{total}}"), capacityNow ("{{pct}}"), trendFull ("{{date}}"), trendNone, perf ("{{peak}}"), diskPerf ("{{max}}"), replication ("{{ok}} / {{total}}"), errors ("{{count}}"), hardware ("{{failed}} / {{total}}"), security ("{{count}}"), attention ("{{red}} / {{orange}}")}`. Each is a full short phrase with the params, e.g. fr capacityNow "{{pct}} utilisé", trendFull "plein estimé {{date}}", trendNone "historique insuffisant", hardware "{{failed}} disque(s) en panne / {{total}}", attention "{{red}} rouge(s), {{orange}} orange".
  - `deck.chart.{locked,unlocked,used,cleanable,free,inUse,spare,failed,latency,thresholdOrange,thresholdRed}`.
  - `deck.perf.{metric,peak,average,read,write,ops}` (peak/average table).
  - `deck.badge.sheet` = "Suite dans l'onglet Excel « {{sheet}} »" / English equivalent.

- [ ] **Step 1: Write failing tests** in `layout.test.ts` (render via `PptxGenJS` + `slideXml`): `messageTitle('h','x'.repeat(200))` length <= 90 and ends with `…`; `addStatusTile` with `link: 5` -> slide rels XML (`ppt/slides/_rels/slide1.xml.rels`, read with `unzipSync`) contains `slide5.xml`; without `link` no such target; `addBadge` text present in XML; `addMessageSlide(pptx,'h',undefined,'Topic')` title text is `h — Topic`, with a message `h — 78 %`; `levelColor(undefined) === THEME.grey`. In `primitives.test.ts`: `addTable` with `x: 7.4, w: 5.43` places the graphic frame at `x="6766560"` (7.4in * 914400, +-1 EMU) and zebra fills `ZEBRA` on row 2 (`srgbClr val="EEF2FB"` present) but not with `zebra: false`; existing tests still pass.
- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/layout.test.ts src/engines/export/pptx/primitives.test.ts`. Expected: FAIL (module / options missing).
- [ ] **Step 3: Implement** `layout.ts`, the `addTable` options and `ZEBRA`; add the two `deck.json` files and register `deck` in `src/i18n/index.ts` for both languages.
- [ ] **Step 4: Add i18n test** in `src/i18n/index.test.ts`: `createT('fr')('deck.title.capacityNow', { pct: '78 %' })` contains `78 %`; `createT('en')('deck.badge.sheet', { sheet: 'S1 X' })` contains `S1 X`.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: all PASS (key-parity test included).
- [ ] **Step 6: Commit** (explicit paths: the files listed above) with subject `feat(export): layout primitives and deck i18n keys`.

---

### Task 2: Summary slide, detail order, build.ts insertion

**Files:**
- Create: `src/engines/export/pptx/detail.ts`, `src/engines/export/pptx/slides/summary.ts`, `src/engines/export/pptx/slides/summary.test.ts`
- Modify: `src/engines/export/pptx/build.ts`, `src/engines/export/pptx/build.test.ts`, `src/test/deck.ts` (add `slideRels(buf): string[]`, rels XML ordered by slide number)

**Interfaces:**
- Consumes (Task 1): `addStatusTile`, `addMessageSlide`/`addTitledSlide`, `statusWord`, `levelColor`, `LAYOUT_B`, `worstLevel`, `THRESHOLDS`.
- Produces `detail.ts`: `export const DETAIL_KEYS = ['identity','value','mtree','cyber','capacityNow','capacityTrend','perf','diskPerf','replication','errors','hardware','security','attention'] as const`; `export type DetailKey = (typeof DETAIL_KEYS)[number]`; `export const detailOffset = (k: DetailKey): number` (1 + index, so target = summaryNumber + detailOffset(k)).
- Produces `summary.ts`: `export function addSummarySlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void`. Summary slide number is `pptx.slides.length` right after `addSlide`.
- `build.ts` holds `const ADDERS: Record<DetailKey, Add>` (compiler enforces completeness) and loops `addSummarySlide` then `DETAIL_KEYS.map(k => ADDERS[k])`.

- [ ] **Step 1: Write failing tests.** `summary.test.ts`: rich system summary contains hostname, the `deck.status.*` word of `worstLevel`, six tile labels, up to 3 finding subjects, and (if `analysis.projection?.dateFull`) the full-by date; minimal system renders with `deck.status.unknown`/"n/a" tiles and no `undefined` or `NaN` in the XML. `build.test.ts`: replace "3 fleet + 13" by "3 fleet + 14 per-system slides" (17 for one rich system, 3 + 28 for rich + minimal); a test that for each system block the summary's rels contain `slide{n+1+k}.xml` for k = 0..5 targets (Capacity -> `capacityNow`, Compression -> `value`, Alerts -> `attention`, Hardware -> `hardware`, Replication -> `replication`, Security -> `cyber`) using `detailOffset`; for rich + minimal the second summary links to its own block (n = 3 + 14 + 1).
- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/slides/summary.test.ts src/engines/export/pptx/build.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `detail.ts`, `summary.ts` (title `deck.summary.title`, subtitle `deck.summary.subtitle`; 3x2 tile grid from y 1.6; tile colour/number per the Global Constraints mapping, helper `levelOf(sys, ruleMatcher, known)` local to the file; capacity big number `fmt.pct(usedPct)`, compression `fmt.factor(totalFactor)`, alerts `deck.summary.value.alerts`, hardware from `facts.diskStates`, replication from `facts.replication` (state error = a `replication.state` finding subject; none configured = grey), security from MTrees `retentionLockEnabled` + encryption; below tiles top 3 findings red first (dot in `LEVEL_COLOR`, `rules.<id>.label`, subject, value) or `deck.summary.noFindings`, and the full-by line when `projection?.dateFull`).
- [ ] **Step 4: Wire** `build.ts` per Interfaces. Detail functions are unchanged by this task; their restyle happens in tasks 3-5 in parallel.
- [ ] **Step 5: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 6: Commit** `feat(export): per-system summary slide with linked tiles` (explicit paths).

---

### Task 3: Restyle `value.ts` slides (Identity, Value, MTrees, Cyber)

**Files:**
- Modify: `src/engines/export/pptx/slides/value.ts`, `src/engines/export/pptx/slides/value.test.ts`

**Interfaces:**
- Consumes (Task 1): `addMessageSlide`, `LAYOUT_B`, `addFootnote`, `addTable` x/w/fontSize options, `deck.title.{identity,value,mtree,cyber}`, `deck.chart.{locked,unlocked}`.
- Produces: the same four exports `addIdentitySlide`, `addValueSlide`, `addMtreeSlide`, `addCyberSlide` (signature `(pptx, sys, ctx) => void`, exactly one slide each, even when data is missing).

- [ ] **Step 1: Write failing tests** keeping the existing content assertions and adding: Identity title contains hostname and model; Value title contains `fmt.factor(totalFactor)` and the chart is on the left (`<p:graphicFrame>` offset x < 5,000,000 EMU... compare chart frame `a:off x` < table frame `a:off x`); MTrees title contains the MTree count; Cyber slide has a doughnut chart (`<c:doughnutChart`) with locked/unlocked values and the lock table; when data is unknown (minimal system) each title equals `${host} — ${topic}` and each function still adds one slide.
- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/slides/value.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** per spec table: Identity = table + a status strip (tile row: availability %, uptime) no chart; Value = bar chart in `LAYOUT_B.chart`, windows table in `LAYOUT_B.table`; MTrees = top-12 bars left, table right (`maxRows` reduced to fit, note keeps remaining count); Cyber = doughnut locked vs unlocked left, MTree lock table right, encryption line as footnote. Replace the local `titled` helper with `addMessageSlide`. Fall back to topic title when unknown.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): restyle value slides` (explicit paths).

---

### Task 4: Restyle `capacity.ts` slides (Capacity now, trend, Perf, Disk perf)

**Files:**
- Modify: `src/engines/export/pptx/slides/capacity.ts`, `src/engines/export/pptx/slides/capacity.test.ts`

**Interfaces:**
- Consumes (Task 1): `addMessageSlide`, `LAYOUT_B`, `addFootnote`, `addTable`, `deck.title.{capacityNow,trendFull,trendNone,perf,diskPerf}`, `deck.chart.*`, `deck.perf.*`, existing `capacity.*` keys, `THRESHOLDS`.
- Produces: same four exports, one slide each in every case (no-perf / no-projection early returns keep the slide).

- [ ] **Step 1: Write failing tests**: Capacity now has a doughnut (`<c:doughnutChart`) with used / cleanable / free GiB values and a table with size, used, avail, cleanable (+ licensed when present); title contains `fmt.pct(usedPct)`. Trend: line chart has 3 series (used, 80 %, 90 % reference at `size*0.8/1024` and `size*0.9/1024`, constant over all labels) and title contains the `dateFull` or the `trendNone` text when `projection` is undefined (use minimal system). Perf: title contains peak write; table has peak and average rows for read, write, ops computed from `facts.perf`; no-perf system still yields a slide with `capacity.noPerf`. Disk perf: bar chart of top disks by latency plus table; no-disks system yields a slide.
- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/slides/capacity.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement.** Trend: projection figures go in the right table (slope, window, date80/90/full), chart left, dashed reference series via the `lineDash` chart option (verify name in pptxgenjs types), `historyNote` as footnote. Perf: read/write lines + ops line stacked in the left chart area, summary table right. Honour `labelEvery`.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): restyle capacity and performance slides` (explicit paths).

---

### Task 5: Restyle `health.ts` slides (Replication, Errors, Hardware, Security, Attention)

**Files:**
- Modify: `src/engines/export/pptx/slides/health.ts`, `src/engines/export/pptx/slides/health.test.ts`

**Interfaces:**
- Consumes (Task 1): `addMessageSlide`, `LAYOUT_B`, `addFootnote`, `addTable`, `statusWord`, `deck.title.{replication,errors,hardware,security,attention}`, `deck.chart.{inUse,spare,failed}`.
- Produces: same five exports (`(pptx, sys, ctx) => void`, one slide each).

- [ ] **Step 1: Write failing tests**: Replication title `ok / total`, table keeps status word + coloured first cell; Errors title contains the active alert count, stability/history lines still present; Hardware has a doughnut with `inUse/spare/failed` values (from `facts.diskStates`), title contains failed/total, enclosures and ports tables still list their rows with remaining-count note; Security title contains the finding count of `security.*`/`time.ntp`; Attention title contains red/orange counts, legend still present; minimal system: all five slides exist with topic-fallback titles.
- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/slides/health.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** per spec table (Replication, Errors, Security, Attention: table + coloured status, no chart; Hardware: doughnut left, enclosures + ports tables stacked right). Free-text `lines()` blocks stay as Calibri text or move into `addFootnote`/a text block under the table; nothing dropped.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): restyle health slides` (explicit paths).

---

### Task 6: Restyle fleet slides

**Files:**
- Modify: `src/engines/export/pptx/slides/fleet.ts`, `src/engines/export/pptx/slides/fleet.test.ts`

**Interfaces:**
- Consumes (Task 1): `addStatusTile`, `statusWord`, `levelColor`, `addTable` zebra / colors.
- Produces: unchanged `addTitleSlide`, `addFleetOverview`, `addFleetAttention` signatures; content unchanged.

- [ ] **Step 1: Write failing tests** (keep existing content assertions): Title slide shows systems count and period inside status tiles (tile labels present); Overview first column is coloured and holds the `statusWord` (`deck.status.*`), same words as the summary slide, replacing `fleet.level.*` (leave the now-unused `fleet.level.*` keys in i18n); Fleet attention rows still cap and note; zero-system deck does not throw.
- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/slides/fleet.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** same visual language as the detail slides; no information removed.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): restyle fleet slides` (explicit paths).

---

### Task 7: Professional annex, `planAnnex` subsections, remove MONO

**Files:**
- Modify: `src/engines/export/annex.ts`, `src/engines/export/annex.test.ts`, `src/engines/export/pptx/slides/annex.ts`, `src/engines/export/pptx/slides/annex.test.ts`, `src/engines/export/pptx/theme.ts` (delete `MONO`)

**Interfaces:**
- Consumes (Task 1): `addTable` (x/w/fontSize 9, zebra), `addBadge`, `deck.badge.sheet`, existing `annex.*` keys.
- Produces in `annex.ts`: `AnnexEntry` gains `subsections: Subsection[]` (from `@/types/asup`, the section's own); `export function freeLines(sub: Subsection): string[]` returns `sub.lines` minus blank-only lines, minus separator lines (`^\s*-+(\s+-+)+\s*$`), minus lines where every non-empty cell of a table's header or of one of its rows appears, in order, in the line (the parser keeps table lines in `Subsection.lines`, so this is how "free" text is recovered). `fits` / `ANNEX` / `sheetName` unchanged.
- `addAnnexSlides(pptx, sys, ctx, systemIndex)` signature unchanged.

- [ ] **Step 1: Write failing tests.** `annex.test.ts`: every entry has `subsections` equal to the section's; `freeLines` on a subsection built from `splitSubsections` of a mini ASUP block (title underline, key: value line, table, trailing `Total: 5`) returns exactly the key line and the total line. `slides/annex.test.ts`: rendered XML of the fixture annex contains no `Courier New`; a fitting section with a parsed table renders a real table (`<a:tbl>` with header cells and the first row cell values); free lines still appear in the XML; a section with `<`/`&`/`"` in a cell round-trips escaped (`&amp;`); non-fitting section shows a preview (first table rows capped to `ANNEX.previewLines`, or lines) and the badge text `deck.badge.sheet` naming the sheet, replacing the italic note; warnings slides still paginate by `TABLE_MAX_ROWS` and render in Calibri (as a one-column zebra table or text). Existing assertions on `big-line-5`, `5 of 50 lines shown` keep passing for sections without tables (keep the `annex.cut` text inside or next to the badge).
- [ ] **Step 2: Run** `npx vitest run src/engines/export/annex.test.ts src/engines/export/pptx/slides/annex.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `planAnnex` + `freeLines`, then the pro rendering: per subsection a small bold title, its tables (8-9 pt, navy header, zebra, capped), then free lines in Calibri 9pt; section without parsed tables = Calibri text of its lines (no monospace). Delete `MONO` from `theme.ts`; `grep -rn "MONO\|Courier" src` must be empty.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): professional annex without monospace` (explicit paths).

---

### Task 8: Workbook widths, autofilter, translated status, annex columns

**Files:**
- Modify: `src/engines/export/xlsx/build.ts`, `src/engines/export/xlsx/build.test.ts`

**Interfaces:**
- Consumes: `AnnexEntry.subsections` and `entry.sheet` from Task 7 (`planAnnex`), `statusWord` from Task 1.
- Produces: `buildWorkbook(input, t): Uint8Array` unchanged signature. Internal helpers: `colWidths(aoa: Cell[][]): { wch: number }[]` (max string length per column over the first 200 rows, `min 8, max 60`), `annexRows(e: AnnexEntry): Cell[][]` (when any subsection has `tables`: per subsection a title row, then per table header row + rows, blank row between blocks; free lines of the subsection as one-cell rows; otherwise `e.lines.map((l) => [l])`).

- [ ] **Step 1: Write failing tests** (read back with `XLSX.read(..., { cellStyles: true })`): every tab has `!cols` with length = header length and widths between 8 and 60; every fixed data tab (all of `COLUMNS`, incl. `Failed files`) has `!autofilter.ref` equal to `A1:<lastCol><lastRow>` (header-only tab: `A1:<lastCol>1`); raw annex tabs have no autofilter; `Systems` status column equals `statusWord(t, worstLevel(findings))` (update the old `['ok','orange','red']` assertion); a raw tab for a section with parsed tables has the table header cells in separate columns of one row (use a synthetic section with a long table in the rich system); a section without tables stays one column; `Failed files` with 0 rows still valid.
- [ ] **Step 2: Run** `npx vitest run src/engines/export/xlsx/build.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** in `build.ts`: set `ws['!cols']` and `ws['!autofilter']` on fixed tabs, `!cols` on raw tabs, status via `statusWord`, raw tab rows via `annexRows`; write with `XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellStyles: true })`. Raw list becomes `[sheet, AnnexEntry][]`.
- [ ] **Step 4: Run** `npm run typecheck && npm run lint && npm run test:run`. Expected: PASS.
- [ ] **Step 5: Commit** `feat(export): workbook widths, autofilter, status word, annex columns` (explicit paths).

---

### Task 9: Final verification and dependencies

**Files:**
- Modify: `src/engines/export/pptx/build.test.ts` (whole-deck tests only), `package.json` / lockfile only if `npm outdated` is not empty

**Interfaces:** consumes everything above.

- [ ] **Step 1: Add whole-deck tests** to `build.test.ts`: for rich + minimal with annex on, in fr and en, concatenated slide XML contains no `Courier New`; per-system block is 14 slides; deck and workbook agree: each system's capacity used % printed in its summary equals the `Systems` tab `usedPct` formatted with `fmt.pct`; every summary link target is `<= total slides`.
- [ ] **Step 2: Run** `npm run typecheck && npm run lint && npm run test:coverage`. Expected: all PASS, coverage >= 75 %.
- [ ] **Step 3: Generate once** `npm run deck -- src/test/fixtures/asup-rich.txt --out <scratch>.pptx --xlsx <scratch>.xlsx --lang fr` into a scratch dir outside the repo and open the PPTX to eyeball overflow on summary, one B slide and one annex slide (no `private/` input). Report issues, do not commit the outputs.
- [ ] **Step 4: Run** `npm outdated` (must print nothing; if not, bump everything, then rerun typecheck, lint, tests) and `npm audit` (must report 0 vulnerabilities).
- [ ] **Step 5: Commit** `test(export): whole-deck invariants` plus any dependency files actually changed (explicit paths).

---

## Self-review

- Spec coverage: summary + links (T2), layout B + message titles + chart per slide table (T3-5), fleet (T6), annex pro + planAnnex subsections + no MONO (T7), workbook widths / autofilter / status / annex columns (T8), `npm outdated`/audit (T9), slide-count + link + Courier + autofilter tests (T2, T7, T8, T9).
- Spec gaps handled by decision: (1) `Subsection.lines` includes table lines, so "remaining free lines" is undefined in the spec; T7 adds `freeLines`. (2) Spec status words OK / Attention / Critique differ from existing `fleet.level.orange` ("Alerte" in fr); new `deck.status.*` keys are used by summary and workbook, fleet slides switch to `deck.status.*` too (T6) so one deck uses one vocabulary. (3) `fits` stays line-count based; tables at 9 pt must still fit, verified in T9 step 3.
- Type consistency: `DETAIL_KEYS` / `detailOffset` (T2), `LAYOUT_B`, `addMessageSlide`, `addStatusTile`, `addBadge`, `addFootnote`, `statusWord`, `levelColor` (T1), `AnnexEntry.subsections` / `freeLines` (T7) are used with the same names in later tasks.
