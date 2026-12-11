# Deliverables value redesign (deck + workbook) — design

Date: 2026-12-11. Status: draft for approval. Precedes P5 (delivery).

## Intent

The deck and the workbook go to the customer's **resilience team**. Today the deck reads like a
data dump (full-width tables, plain text lines) and the annex looks like a VT100 terminal
(Courier New 7pt raw text). Before going online the documents must show *value* at a glance and
look professional, while keeping **as much information as today** (user: "On garde un maximum
d'infos"; "On garde l'annexe mais plus pro").

## Goals

- Per system, a **summary slide** (dashboard) that tells the story in one look, with tiles that
  link to the detail slides.
- All detail slides restyled in one layout family: **chart left, table right** (style "B") where a
  chart adds meaning; table + coloured status where it does not.
- **Message titles**: each detail slide title states the conclusion with a number
  (e.g. `dd-system-01 — 78 % utilisé, plein estimé 08/2027`), not just a topic.
- **Professional annex**: no monospace. Parsed subsection tables rendered as real tables (navy
  header, zebra rows, Calibri); free text in Calibri; overflow shown as a badge naming the Excel tab.
- **Workbook** easier to explore: column widths, autofilter on every data tab, raw annex tabs split
  into real columns when the parser recognised a table.

## Non-goals

- No change to parse / facts / analytics / findings logic. Only rendering (`src/engines/export/`)
  and i18n strings change.
- No information removed from deck or workbook. Slide count per system grows by one (summary).
- No cell colours / bold in Excel (see constraints).
- No new UI (React) work, no new export options.

## Anti-goals

- Anything that looks like a terminal (monospace, raw dumps) in the deck.
- A stale or unmaintained dependency (user: "on ne va pas prendre un truc périmé"). ExcelJS was
  rejected for this reason.
- A slide whose numbers disagree with the workbook.

## Constraints

- 100% client-side; no network call carries ASUP content.
- Dependencies stay as they are: pptxgenjs 4.0.1, xlsx (SheetJS CE) 0.20.3. `npm outdated` empty,
  `npm audit` clean before PR.
- SheetJS CE writes **no cell styles** (fill, bold, fonts are Pro only) and no freeze panes. It
  does write `!cols` widths (with `cellStyles: true` on write) and `!autofilter: { ref }`.
  Verified via Context7 on 2026-12-11.
- pptxgenjs supports internal links: `hyperlink: { slide: n }` on text, shapes and images
  (verified via Context7). Target slide numbers must be known when the summary is drawn.
- Theme stays: `THEME` palette, `FONT = 'Calibri'`, 13.333 x 7.5 in. `MONO` must no longer be used
  in the deck (remove the constant if nothing else uses it).
- Synthetic fixtures only in tests (`src/test/fixtures/asup-rich.txt`, `asup-minimal.txt`).
  `private/` is never read.
- Strings in both `fr` and `en` (i18n via `createT`); Excel tab names stay untranslated (the deck
  cites them).

## Approaches considered

1. **One project, in order** (picked by the user): shared layout primitives first, then summary
   slide, the 13 detail slides, annex, fleet slides, workbook. One spec, one plan. The primitives
   are shared by everything, so they are built once and reused.
2. **Two projects (deck, then workbook)**: earlier deck delivery, but two specs/plans for a
   workbook change that is about one file. Rejected by the user.
3. **Rewrite the slide engine**: high cost, no gain; current per-topic slide modules are already
   well split. Rejected.

Excel library: **keep SheetJS CE** (picked by the user) over ExcelJS (styled cells, but last
release 2023: stale, against the up-to-date rule).

## Deck structure (decided)

```
Title · Fleet overview · Fleet attention              (restyled, same content)
per system:
  Summary (new, tiles linking to details)
  Identity · Value (compression) · MTrees · Cyber · Capacity now · Capacity trend
  · Perf · Disk perf · Replication · Errors · Hardware · Security · Attention   (restyled "B")
annex (if enabled), per system: section slides · parse-warning slides          (restyled, pro)
```

Detail order is unchanged. Each detail `add*Slide` adds exactly one slide; this invariant is what
lets the summary compute target slide numbers (`summaryIndex + 1 + k`). A test must pin it.

## Summary slide (decided)

- Title: hostname + overall status word (OK / Attention / Critique from `worstLevel`), subtitle:
  model, DD OS, ASUP date.
- Six tiles, each a coloured status bar (green / orange / red / grey when unknown), a big number,
  a short label, and an internal link to its detail slide:
  1. **Capacity** — used % ; links to Capacity now.
  2. **Compression** — total factor (x:1) ; links to Value.
  3. **Alerts / attention** — count of findings (red/orange split) ; links to Attention.
  4. **Hardware** — failed disks / total ; links to Hardware.
  5. **Replication** — contexts in error / total ; links to Replication.
  6. **Security** — retention-lock MTrees / total, encryption state ; links to Cyber.
- Under the tiles: top 3 findings (level dot + subject + value), and the capacity "full by" date
  if a projection exists.
- Tile colour comes from the existing findings (rule ids already used by the detail slides) and
  `THRESHOLDS`; no new rule.

## Detail slides (decided)

Layout "B": chart on the left ~55 % width, table on the right ~45 %, message title, optional
one-line footnote. Where a slide already has a chart it is moved into this layout.

| Slide | Chart | Table |
|---|---|---|
| Identity | none | identity table + availability; status strip |
| Value | bar pre/post comp (exists) | windows table (exists) |
| MTrees | top-12 factor bars (exists) | MTree table (exists) |
| Cyber | doughnut: locked vs unlocked MTrees | MTree lock table (exists) |
| Capacity now | doughnut: used / cleanable / free | size, used, avail, cleanable, licensed |
| Capacity trend | line used TiB (exists) + 80 % / 90 % reference | projection figures |
| Perf | read/write and ops lines (exists) | peak / average summary |
| Disk perf | bar: top disks latency | top disks table (exists) |
| Replication | none | contexts table (exists), coloured status |
| Errors | none | as today |
| Hardware | doughnut: disk states in use / spare / failed | enclosures + ports (exists) |
| Security | none | as today, coloured status |
| Attention | none | findings table (exists) |

Message titles (fr/en keys), examples of intent — exact wording left to the builder:
capacity now "78 % utilisé", trend "plein estimé 08/2027" or "historique insuffisant", value
"facteur 12,4:1", hardware "0 disque en panne / 60", replication "2 contextes sur 3 OK",
attention "3 points rouges, 5 orange". When a value is unknown the title falls back to the topic.

Truncation notes (`common.truncated`, pointing to the Excel tab) stay; table row caps may shrink
to fit the half-width layout as long as the note shows the remaining count.

## Fleet slides

Title, Fleet overview and Fleet attention get the same visual language (status tiles / coloured
status column). Content unchanged.

## Annex (decided, mockup approved)

- Same planning as today (`planAnnex`, `ANNEX` limits, `sheetName`): what fits shows in full, what
  does not shows a preview and a note; parse warnings paginated by `TABLE_MAX_ROWS`.
- Rendering changes:
  - Subsections with parsed `tables` render as tables (navy header row, zebra rows, Calibri ~9pt,
    `TABLE_MAX_ROWS`-style capping).
  - Remaining free lines render in Calibri as text (key: value lines stay readable as-is).
  - Overflow: a visible badge/pill ("Suite dans l'onglet Excel « S1 … »") instead of the italic
    mono note.
- No Courier New anywhere in the deck.

## Workbook (decided)

- Every data tab: header row unchanged, `!autofilter` over the header + data range, `!cols` widths
  from content length (capped), written with `cellStyles: true`.
- `Systems` stays the first tab and is the summary: its `status` column shows the translated
  word (OK / Attention / Critique) instead of `ok/orange/red`.
- Raw annex tabs: when the section's subsections have parsed `tables`, write them as real columns
  (header row then rows, one block per subsection, a blank row between blocks, subsection title
  above each block); otherwise one line per row as today.

## Calls made after the builder check (author's calls, correct on review)

- **Slide-count invariant holds today**: every detail `add*Slide` calls `addTitledSlide` before any
  early return (no perf, no MTrees, no projection), so each adds exactly one slide. Link targets
  are `summaryIndex + 1 + k`; a test pins the per-system slide count to 14.
- **Tile colour mapping** (worst level of the findings whose `ruleId` matches; no finding = green;
  no underlying data = grey with "n/a"):
  - Capacity: `capacity.used`, `capacity.projection`, `capacity.license`.
  - Compression: `reduction.mtree`.
  - Alerts / attention: all findings.
  - Hardware: `disk.*`, `hardware.nvram`, `network.*`.
  - Replication: `replication.*`; no contexts = grey "none configured".
  - Security: `security.*`, `time.ntp`.
  Tiles are always shown (fixed grid, stable links).
- **Trend reference lines**: two extra constant line series at `THRESHOLDS.usedPctOrange` and
  `usedPctRed` of size (TiB), dashed, orange/red. No shape overlays.
- **Coloured status in tables**: reuse the existing `addTable` `colors` mechanism (fill on the
  first cell, white bold text) and keep the status *word* in a cell, so print / colour-blind
  readers still get it.
- **Workbook `Systems.status`**: the translated word replaces the raw code. Only
  `xlsx/build.test.ts` reads it today; update that test. No other consumer.
- **Annex columns**: `planAnnex` (export layer, in scope) gains the section's `subsections` on
  each `AnnexEntry`, so deck annex and workbook raw tabs share one plan. Raw tab names are already
  unique per system (`S<n> ` prefix), so systems never share a tab.
- **Autofilter**: on the fixed data tabs (including `Failed files`); none on raw annex tabs (blocks
  with blank rows). Widths on all tabs.

## Left to the builder

- Exact coordinates, font sizes, tile geometry, zebra colour (a `THEME`-derived light tint).
- Exact fr/en wording of message titles and badge text.
- Width heuristic for `!cols`.
- Helper names and how primitives are split (`primitives.ts` may grow or split into a
  `layout.ts`).
- Tests: per-slide tests keep checking the content is present (text/table cells, chart type);
  add tests for slide-count invariant, summary link targets, no `Courier New` in the generated
  deck XML, autofilter/widths present in the workbook, annex tables split into columns.
