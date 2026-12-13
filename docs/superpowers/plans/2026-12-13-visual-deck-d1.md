# Visual deck — delivery 1 Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the deck into a visual story (traffic lights, a chart on every view, no data tables, palette "Ardoise & sarcelle"), with web tables folded under their visuals.

**Architecture:** Views stay pure `ViewBuilder`s; a new `Chart` kind `lights` carries the traffic lights (one row on the summary, one row per system on the fleet slide). The PPTX renderer stops drawing tables except on `annex` and `title` views and points to the Excel tab instead. The web reuses the same views; tables move into closed `<details>`.

**Tech Stack:** TypeScript strict, pptxgenjs, React 19, Tailwind 4, Vitest, Biome.

**Spec:** `docs/superpowers/specs/2026-12-13-visual-deck-design.md` (delivery 1 only; the Sankey is delivery 2).

## Global Constraints

- An unknown value is never drawn as a segment, bar or green light: tone `unknown` (grey `B8BEC7`) and the existing "non fourni" / `common.notAvailable` wording.
- No new dependency. No gradients, no rasterised images, no XML patching of the PPTX.
- Annex unchanged: the `annex` option stays, enabled by default, and annex views keep their tables in the deck.
- Excel workbook content unchanged.
- fr/en i18n key parity (the existing parity test must stay green).
- KISS, DRY, functional: pure helpers, no classes, no speculative options. Biome: single quotes, no semicolons, 2 spaces, 100 cols. Tests next to source.
- Synthetic fixtures only (`src/test/*`); never read or reference `private/`.
- Verify with `./node_modules/.bin/biome check .`, `npm run typecheck`, `npx vitest run`.

Palette B (exact values, no `#` in pptx, with `#` in CSS):

| THEME key / CSS var | Value |
|---|---|
| `primary` / `--color-primary` | `2F6F7E` |
| `accent` / `--color-accent` | `8FB8C9` |
| `text` / `--color-text` | `2B3440` |
| `sub` / `--color-sub` | `6B7480` |
| `surface` / `--color-surface` | `F7F8FA` |
| `track` / `--color-track` | `E3E7EC` |
| `ok` / `--color-ok` | `5A9E7C` |
| `orange` / `--color-orange` | `E3A23B` |
| `red` / `--color-red` | `D9624E` |
| `unknown` / `--color-unknown` | `B8BEC7` |
| `white` | `FFFFFF` |

Shading (delivery 1): every non-dashed line series is also drawn as an area at 20% opacity behind its line (PPTX `chartColorsOpacity: 20`; web `fill-opacity` 0.2). Dashed series (thresholds, projection) stay plain lines. Deferred to delivery 2 (needs typed series): the projection area in accent and the red tint above the threshold. The workbook has no status fills today, so "Excel follows the palette" needs no change.

## Review Focus

1. A fifer system with topics not provided: its lights are grey with the not-provided value, and no ring or bar is drawn for a missing topic (Task 3 test "fifer: no ring for not-provided alerts").
2. A topic with zero items (no replication context, no certificate, no concern): no chart at all, never an empty or all-green ring (Task 3 tests "no chart when empty").
3. A certificate whose `validUntil` does not parse: not drawn, counted in the note (Task 3 test "unparseable date counted, not drawn").
4. A single-system deck: no fleet slide; summary lights still link to existing detail slides (Task 2 test "summary light links resolve").
5. The annex keeps its tables in the deck while detail views lose theirs (Task 5 test "annex keeps tables").

---

### Task 1: Palette B and semantic colour tokens

**Files:**
- Modify: `src/engines/export/pptx/theme.ts`, every `THEME.<key>` user under `src/engines/export/pptx/`
- Modify: `src/index.css`, `src/components/view/tone.ts`, every Tailwind class using the old colour names under `src/`
- Test: `src/engines/export/pptx/theme.test.ts` (create)

**Interfaces:**
- Produces: `THEME` with exactly the keys of the palette table above; `TONE_COLOR: Record<Tone, string>` mapping `ok→ok, orange→orange, red→red, unknown→unknown, primary→primary, accent→accent, muted→track`; CSS vars `--color-<key>` and Tailwind classes `text-sub`, `bg-primary`, `border-track`, `bg-surface`, etc.; `TONE_VAR` mapping the same way to `var(--color-…)`.

- [ ] **Step 1: Write the failing test** `theme.test.ts`:

```ts
it('pins palette B', () => {
  expect(THEME).toEqual({
    primary: '2F6F7E', accent: '8FB8C9', text: '2B3440', sub: '6B7480', surface: 'F7F8FA',
    track: 'E3E7EC', ok: '5A9E7C', orange: 'E3A23B', red: 'D9624E', unknown: 'B8BEC7',
    white: 'FFFFFF',
  })
})
it('never paints unknown like ok or like body text', () => {
  expect(TONE_COLOR.unknown).not.toBe(TONE_COLOR.ok)
  expect(TONE_COLOR.unknown).not.toBe(THEME.sub)
})
```

- [ ] **Step 2: Run** `npx vitest run src/engines/export/pptx/theme.test.ts` — FAIL.
- [ ] **Step 3: Implement.** Replace the old keys (`navy, ice, darkText, grey, lightBg, green, gold, teal`) by the new ones; map old uses by meaning: navy→primary, ice→track (borders, zebra base), darkText→text, grey→sub for text and unknown for tone, lightBg→surface, green→ok, teal→accent; drop `gold` (unused). `ZEBRA` becomes a light tint of `track` (`F1F3F6`). Rename CSS vars and classes the same way (`text-grey`→`text-sub`, `bg-navy`→`bg-primary`, `text-navy`→`text-primary`, `border-ice`→`border-track`, `bg-light`→`bg-surface`, `border-teal`→`border-accent`, `border-grey`→`border-sub`).
- [ ] **Step 4: Run** typecheck, biome, full vitest — PASS (update snapshot-like assertions that pinned old hex values).
- [ ] **Step 5: Commit** `feat(theme): palette B, semantic colour tokens`.

### Task 2: Theme lights (`lights` chart kind, summary and fleet)

**Files:**
- Create: `src/engines/views/themes.ts`, `src/engines/views/themes.test.ts`
- Modify: `src/engines/views/types.ts`, `src/engines/views/summary.ts`, `src/engines/views/fleet.ts`, `src/i18n/{fr,en}/*.json` (fleet matrix wording if needed)

**Interfaces:**
- Consumes: `levelOf`, `countLevel`, `worstLevel` from `views/helpers.ts`.
- Produces:
  - `Chart` gains `{ kind: 'lights'; cols: string[]; rows: { label: string; link?: string; cells: Tile[] }[] }` (cells in `cols` order; `Tile.link` targets a view id).
  - `themeTiles(sys: SystemDeckData, ctx: SlideCtx, i: number): Tile[]` — the six tiles moved verbatim from `summaryView` (capacity, compression, alerts, hardware, replication, security; same values, tones, links).
  - `summaryView`: `tiles: []`, `charts: [{ kind: 'lights', cols: labels, rows: [{ label: '', cells: themeTiles(...) }] }]`, the top-findings table replaced by `text` lines `"<level word> · <rule label> — <subject> (<value>)"` (max 3, red first); `text` keeps `deck.summary.noFindings` when there is none.
  - `fleetView`: adds a `lights` chart, one row per system (`label` = hostname, `link` = `s<i>-summary`, cells = `themeTiles(sys, ctx, i)`); its table stays (the renderer hides it in the deck).

- [ ] **Step 1: Write failing tests** in `themes.test.ts`, using `src/test` fixtures:
  - `themeTiles` returns 6 tiles whose labels/values/tones equal today's summary tiles for the default fixture (pin the six `tone`s).
  - "fifer: alerts light unknown": `themeTiles(fiferSystem())` alerts tile has `tone: 'unknown'` and the not-provided value.
  - "summary light links resolve": for a one-system deck, every `link` of the summary `lights` cells is the id of a view returned by `buildViews`.
  - "fleet matrix": with two systems, the fleet view has one `lights` chart with 2 rows, 6 cells each, row links `s0-summary`, `s1-summary`.
  - "summary has no table": `summaryView(...).tables` is `[]` and `text` lists at most 3 findings, red first.
- [ ] **Step 2: Run** them — FAIL.
- [ ] **Step 3: Implement** as in Interfaces. Existing summary/fleet tests that assert `tiles` move to the `lights` chart.
- [ ] **Step 4: Run** full suite, typecheck, biome — PASS.
- [ ] **Step 5: Commit** `feat(views): theme lights on summary and fleet`.

### Task 3: A visual for every table-only view

**Files:**
- Modify: `src/engines/views/helpers.ts`, `src/engines/views/health.ts`, `src/engines/views/fifer.ts`, `src/engines/views/fleet.ts`, `src/engines/findings/evaluate.ts` (export `daysUntil` only), i18n for new chart/legend labels
- Test: `src/engines/views/visuals.test.ts` (create)

**Interfaces:**
- Produces in `helpers.ts`:
  - `ring(items: { label: string; tone: Tone }[]): Chart | undefined` — one `doughnut` slice per distinct label, value = count, in first-seen order; `undefined` for an empty list.
  - `severityTone(s: string): Tone` — moved from `fifer.ts` and extended: `critical|high|error|emergency|alert` → `red`; `major|medium|warning` → `orange`; `minor|low|notice|info` → `accent`; anything else → `unknown`. Never `ok`.
- Charts added (each only when its list is non-empty, so an empty topic has no chart):
  - replication: `ring` of contexts by state; tone = `subjectTone(findings, ['replication.state'], <subject used today>)` ?? (`enabled === false` → `muted`) ?? (`state` undefined → `unknown`) ?? `ok`.
  - errors: `ring` of `alerts` by severity (`severityTone`). Not added when the alerts section is absent (`hasAlerts` false).
  - attention: `ring` of findings by level word (`red`/`orange` tones).
  - concerns: `ring` of concerns by severity (`severityTone`).
  - security: horizontal `bar`, one category per certificate with a parseable `validUntil`, value = `max(0, daysUntil(validUntil, ctx.now))`, tone per point = `subjectTone(findings, ['security.certificate'], c.subject || c.kind) ?? 'ok'`, soonest first, at most 15; a note counts certificates not drawn (beyond 15, or date missing/unparseable); expired certificates keep value 0 and their category label gets the suffix ` (expiré)` / ` (expired)` via i18n.
  - fleetAttention: horizontal `bar`, categories = hostnames, two series `red` and `orange` (counts), tones `red`/`orange`.
  - cve already has its doughnut: unchanged.

- [ ] **Step 1: Write failing tests** in `visuals.test.ts`:
  - "no chart when empty": a system with no replication contexts, no certificates, no alerts, no findings gives `charts: []` on replication, security, errors, attention.
  - "replication ring": 2 normal + 1 failing context → slices `[ok: 2, red: 1]` with the failing tone from the finding.
  - "security bars": three certificates (expired, 20 days, unparseable) → 2 bars, expired first with value 0 and the expired suffix, tones from findings; note says 1 not drawn.
  - "unparseable date counted, not drawn" (covered above; keep it as its own `it`).
  - "fifer: no ring for not-provided alerts": the errors view of `fiferSystem()` has no doughnut.
  - "severityTone never ok": for `['critical','warning','info','', 'whatever']` no result is `'ok'`.
  - "fleet attention bars": two systems → categories = both hostnames, series red/orange with their counts.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** per Interfaces; reuse `subjectTone`, `countLevel`; `daysUntil` is the one from `findings/evaluate.ts`, now exported (no copy).
- [ ] **Step 4: Run** full suite, typecheck, biome — PASS.
- [ ] **Step 5: Commit** `feat(views): a chart on every table-only view`.

### Task 4: Every detail table names its Excel tab

**Files:**
- Modify: view builders whose tables lack `sheet` (find them with the test)
- Test: `src/engines/views/sheets.test.ts` (create)

**Interfaces:**
- Produces: every table of every view whose `kind` is not `annex` or `title` has `sheet` set to an existing workbook tab name (the names `buildWorkbook` writes).

- [ ] **Step 1: Write failing test**: build the views for the default ASUP fixture, a two-system deck, and `fiferSystem()` (fr and en); for each non-annex, non-title view, each table has a `sheet` that is in the sheet name list of `buildWorkbook` for the same input.
- [ ] **Step 2: Run** — FAIL if any table lacks a tab (if it passes at once, keep the test as the guard and move on).
- [ ] **Step 3: Set** the missing `sheet` values (summary top findings is gone since Task 2; fleet → `Systems`, fleetAttention → `Attention`).
- [ ] **Step 4: Run** full suite — PASS.
- [ ] **Step 5: Commit** `test(views): every deck table points to its Excel tab`.

### Task 5: PPTX renderer — lights, no tables, shading

**Files:**
- Modify: `src/engines/export/pptx/render.ts`, `src/engines/export/pptx/layout.ts`, i18n (`deck.detailInExcel`)
- Test: `src/engines/export/pptx/render.test.ts`

**Interfaces:**
- Consumes: `lights` chart (Task 2), `ViewTable.sheet` (Task 4), `THEME`/`TONE_COLOR` (Task 1).
- Produces:
  - `addLights(slide, chart: Extract<Chart, { kind: 'lights' }>, box, slideOf)`: a grid, one column per `cols` entry, one row per `rows` entry; each cell an `ellipse` filled `TONE_COLOR[cell.tone]` (diameter ≤ 0.6 in), the value under it (bold, `THEME.text`) and, on the first row only, the column label above it (`THEME.sub`); a non-empty row label on the left, clipped with `clip`, hyperlinked to `slideOf(row.link)`; each disc hyperlinked to `slideOf(cell.link)`.
  - `renderView` draws `view.tables` only when `view.kind` is `annex` or `title`. Otherwise, when the view has tables, it appends the footnote `t('deck.detailInExcel', { sheets })` (distinct sheet names joined by `, `), fr "Détail : onglet Excel {{sheets}}", en "Details: Excel tab {{sheets}}".
  - Charts take the full body width (`x: 0.5, w: FULL_W`) when the view has no facts and no text; otherwise today's left column with facts/text on the right.
  - Line charts: each non-dashed series is also drawn as an `area` group at `chartColorsOpacity: 20`, behind the lines.

- [ ] **Step 1: Write failing tests** in `render.test.ts` with the existing mock slide:
  - "detail view draws no table": a view with a table and `kind: 'replication'` → no `addTable` call; notes contain "Excel" and the sheet name.
  - "annex keeps tables": `kind: 'annex'` view → `addTable` called.
  - "lights": a `lights` chart with 1 row × 6 cells → 6 `ellipse` shapes with the tone colours and hyperlinks to the linked slides.
  - "full width chart": a view with one chart, no facts/text → `addChart` box `w` equals `FULL_W`.
  - "area shading": a line chart with one solid and one dashed series → the multi-type call includes an `area` group holding only the solid series, with `chartColorsOpacity: 20`.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** per Interfaces; remove helpers left unused by the table removal only if nothing else uses them (annex still uses `addViewTable`).
- [ ] **Step 4: Run** full suite, typecheck, biome — PASS, including the e2e tests in `src/test/*E2e.test.ts`.
- [ ] **Step 5: Commit** `feat(pptx): lights, no detail tables, shaded lines`.

### Task 6: Web — lights, folded tables, accessible scrolling

**Files:**
- Modify: `src/components/view/Chart.tsx`, `src/components/view/DataTable.tsx`, `src/components/view/ViewSection.tsx`, i18n (`ui.table.rows`)
- Test: `Chart.test.tsx`, `DataTable.test.tsx`, `ViewSection.test.tsx`

**Interfaces:**
- Consumes: `lights` chart (Task 2), tokens (Task 1).
- Produces:
  - `Chart` renders `lights` as a grid: column labels, one row per entry, a coloured disc per cell (`TONE_VAR[tone]`) with its value; disc and row label are `<a href="#<link>">` when linked; each disc has an accessible name `"<col label>: <value>"`.
  - Line charts: a filled `polygon` under each non-dashed series at `fill-opacity` 0.2.
  - `DataTable`: wrapper `div` with `tabIndex={0}`, `role="region"`, `aria-label` = table title or the view title passed as a prop, `max-block-size: min(500px, 80vh)`, `overflow: auto`; `thead` sticky (`position: sticky; top: 0`).
  - `ViewSection`: each table inside `<details>` whose `<summary>` reads "<title or view title> — N lignes / rows"; `open` only when the view has no tiles, no charts and no facts. Annex sections keep today's behaviour.

- [ ] **Step 1: Write failing tests**:
  - "lights grid": a `lights` chart with 2 rows × 6 cells renders 12 discs, each with an accessible name, linked discs are anchors.
  - "table folded under a chart": a view with a chart and a table → the table's `<details>` has no `open`.
  - "table open without visual": a view with only a table → `<details open>`.
  - "scroll region": the table wrapper has `tabindex="0"`, `role="region"` and a non-empty `aria-label`.
  - "area under line": a line chart with one solid series renders one `polygon` with `fill-opacity` 0.2.
- [ ] **Step 2: Run** — FAIL.
- [ ] **Step 3: Implement** per Interfaces.
- [ ] **Step 4: Run** full suite, typecheck, biome — PASS.
- [ ] **Step 5: Commit** `feat(web): lights, folded tables, accessible table scroll`.

## Waves

`[T1] → [T2] → [T3] → [T4] → [T5, T6]` (T5 and T6 touch disjoint files).
