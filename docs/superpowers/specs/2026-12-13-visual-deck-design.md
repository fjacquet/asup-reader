# Visual deck: traffic lights, rings, Sankey, no tables in the deck

Date: 2026-12-13. Status: approved by the user on 2026-12-13.

## Intent

The deck reads like a copy of the Excel workbook: about half the views show only tables, and the
others put a table next to every chart. The customer's resilience team reads the deck alone and
must see the state and the value at a glance. The user wants "plus de visuel, moins de tables":
the deck becomes the real graphic story; the numbers live in Excel ("pas la peine de copier
Excel"), and on the web they stay one click away in folded tables.

## Goals

- Every deck slide carries a visual: traffic lights, rings, bars, lines, or a Sankey.
- No data table in the deck. A view whose rows matter says where they live: "Détail : onglet
  Excel <Sheet>".
- Traffic lights per theme: a system light row on each summary slide, a systems × themes light
  matrix on the fleet slide.
- Sankey flows drawn as native, editable PowerPoint shapes and as SVG on the web, from one pure
  geometry module.
- Web: every table folded (closed `<details>`) under its visual; open only when the view has no
  visual at all.

## Non-goals

- No change to the Excel workbook content (it already holds every table and the annex tabs).
- No change to facts, analytics or findings rules. Lights reuse today's finding levels.
- No new chart library, no rasterised images, no gradients (pptxgenjs fills are solid + alpha).
- No mobile card layout for web tables.

## Anti-goals (a failure even if it works)

- An unknown value drawn as a flow, a ring segment, a bar or a green light. Unknown is grey and
  labelled "non fourni" / "not available", never green, never a zero-width flow presented as fact.
- A number dropped with no pointer to where it lives (Excel tab or folded web table).
- A slide left empty because its table was removed.

## Constraints

- 100% client-side; the CLI (`npm run deck`) must keep working in Node.
- No new dependency. pptxgenjs `custGeom` supports `moveTo`, `lnTo`, `cubicBezTo`, `close`
  and fill transparency (checked in its docs); that is enough for Sankey ribbons.
- Views stay pure `ViewBuilder`s shared by the PPTX renderer and the web components.
- fr/en i18n key parity (tested). KISS, DRY, functional; Biome rules; tests next to source.

## Approaches

- **A, chosen: native vector everywhere.** A pure module computes geometry (Sankey columns and
  ribbons, light grid, ring segments). The PPTX renderer draws it with shapes and native charts;
  the web draws SVG. Sharp at any size, editable in PowerPoint, no dependency, CLI unchanged.
  Cost: we write the Sankey layout ourselves (~100 pure, testable lines).
- B: one SVG renderer, pasted into the PPTX as a PNG. One code path, but not editable, can blur
  on a projector, and the CLI would need a canvas dependency.
- C: native pptxgenjs charts only. Cheapest, but no Sankey, the centrepiece the user asked for.

## Design

### Themes and lights

Six themes, the six summary tiles of today: capacity, compression, alerts, hardware,
replication, security. Their level computation moves out of `summaryView` into one pure helper
(e.g. `themeLevels(sys) → { theme, level, value, link }[]`) used by the summary slide, the fleet
matrix and the web. Level values: `ok | orange | red | unknown`. `unknown` (grey) covers missing
data and topics a fifer export does not provide.

- Summary slide: the six tiles render as lights (a coloured disc plus label and value), each still
  linking to its detail slide. The "top findings" table disappears from the deck; the attention
  slide carries the findings.
- Fleet slide (more than one system): a matrix, one row per system, one column per theme, each
  cell a light. Replaces the fleet table in the deck (the Systems Excel tab keeps the numbers).
  On the web the matrix is added above the fleet table, which is folded. *(Builder's call.)*
- Every system shows the same six themes, fifer systems included: a theme with no data is a grey
  light marked "non fourni", never hidden, so matrix columns stay aligned. *(Builder's call.)*

### A visual for every view

Today's table-only views get one native chart each:

| View | Visual |
|------|--------|
| replication | ring of contexts by state (normal / error / disabled / unknown) |
| errors | ring of active alerts by severity; tiles stay |
| security | horizontal bars: days until each certificate expires, toned by the existing threshold, soonest first, at most 15 (rest counted in a note). An expired certificate is a red bar of length 0 labelled "expiré". Certificates with no date are counted in a note, not drawn. *(Builder's call.)* |
| attention | ring of findings by level (red / orange) |
| concerns (fifer) | ring of concerns by severity |
| cve (fifer) | ring of CVEs by severity |
| fleetAttention | stacked horizontal bars: red and orange findings per system |
| identity | keeps its facts block (key/value, not a table) |

A view with no data for its visual shows the "non fourni" mark, never an empty or green chart.

### Deck without tables

- The PPTX renderer no longer draws `view.tables`. When a view has tables, a footnote names the
  Excel tab (`ViewTable.sheet` already exists; tables without one get it set).
- The freed space goes to the chart (full width when there is one chart).
- The annex is unchanged (user's decision): the `annex` option stays, enabled by default, in the
  UI checkbox and the CLI `--no-annex` flag, for both deck and web. It is the one deliberate place
  where raw content stays in the deck.

### Web

- `DataTable` is wrapped in a `<details>` closed by default when the view has tiles, charts or
  lights; open when it has none. Summary line: table title + row count.
- Fixes from the modern-web guidance (`responsive-table`): the scroll wrapper gets
  `tabindex="0"`, `role="region"` and an accessible name; `thead` is sticky inside a wrapper
  bounded by `max-block-size: min(500px, 80vh)`.
- Web renders lights, rings and Sankey from the same view data as the deck.

### Sankey (delivery 2)

A new `Chart` kind: `{ kind: 'sankey'; nodes: { id, label, tone }[]; links: { from, to, value,
tone }[] }`. A pure layout function places nodes in columns (height ∝ value) and returns each
link as a ribbon path (two cubic Béziers) in abstract units; the PPTX renderer scales it to
`custGeom` shapes with ~40% fill transparency, the web to SVG `<path>`.

Flows, each drawn only when every value it needs is known:

1. Data reduction (value view): logical (pre-comp) → after dedup (pre / global factor) → physical
   (post-comp), from `facts.compression.last7d` only (`preCompGiB`, `globalFactor`,
   `localFactor`, `postCompGiB`), never mixed with current-state values. Any of them missing: no
   Sankey, the view keeps its bars. *(Builder's call.)*
2. MTree distribution (mtree view): top N MTrees + "others" → total logical → physical.
3. Replication (replication view): source MTree / context → destination host; width = number of
   contexts (sizes are not in the data); unknown destination → grey "non fourni" node.

### Palette "Ardoise & sarcelle" (user's choice, mockup B)

Less military than today's navy: soft slate and teal, muted status colours, shading by
transparency only (native PowerPoint, editable; no gradients, no XML patching).

| Token | Today | New |
|-------|-------|-----|
| primary (bands, main series) | navy `1E2761` | teal slate `2F6F7E` |
| accent (secondary series, projection) | ice `CADCFC` | `8FB8C9` |
| text | `21295C` | `2B3440` |
| sub text | `6B7291` | `6B7480` |
| slide / light background | `F5F7FC` | `F7F8FA` |
| track (ring background, grid) | — | `E3E7EC` |
| ok | `2E8B57` | sage `5A9E7C` |
| orange | `E07B00` | amber `E3A23B` |
| red | `C0392B` | coral `D9624E` |
| unknown | grey | `B8BEC7` (clearly lighter than ok; never confusable with it) |

Shading rules: area under a trend line filled with the series colour at ~80% transparency; the
projection area in accent at ~78%; a threshold zone (e.g. capacity above the red limit) tinted
red at ~90%; Sankey ribbons at ~60%. Lights are solid discs (the web may add a soft inner
shadow). The web uses the same tokens (Tailwind theme), so deck and page match. Excel status fills
follow the same status colours.

## Deliveries

1. Lights (summary + fleet matrix), a visual for every table-only view, deck without tables, web tables folded + accessibility fixes.
2. Sankey: chart kind, layout module, PPTX and web renderers, the three flows.

Delivery 1 also switches the palette. Delivery 1 ships the missing rings and bars together with the table removal, so no slide is ever
left empty.

## Left to the builder

Exact slide geometry, light size, ring hole size, Sankey column spacing and the "N" of top MTrees;
colours from `THEME` and the existing tone mapping; i18n wording within the existing style.
