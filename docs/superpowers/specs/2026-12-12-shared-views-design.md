# Shared views: one model for deck and web

Date: 2026-12-12. Status: draft, awaiting approval.

## Why

The web UI is public (GitHub Pages), so it is the tool's first impression, and today it is two flat tables.
The deck still has slides that are nearly empty: a one-row fleet table, loose text lines, and an annex of raw `KEY=VALUE` dumps.
The deck already computes what matters for each of its 14 views (the message title, chart data, the table, levels).
That logic is tangled with pptxgenjs calls in `slides/*.ts` (~2,000 lines), so the web cannot reuse it.

Goal: one pure model of what to show. The deck and the web render it, so they show the same information and cannot drift.

## Principles (user directive: KISS, DRY, functional)

- **KISS:**
  - Plain data types, one generic renderer per medium.
  - No per-view rendering code, and no chart library.
- **DRY:**
  - Each fact, title, threshold and level is computed once, in the view layer.
  - Renderers never compute business values.
- **Functional:**
  - View builders are pure: `(sys, ctx) => View`.
  - No mutation, no classes, no I/O.
  - Side effects (pptxgenjs, React DOM) live only at the renderer edge.

## Goals

1. `src/engines/views/`: pure builders returning a `View` per section (summary, the 13 detail keys, annex).
2. **Deck:** one generic B-layout renderer (chart left, table right, tiles on top, facts as a key/value table). It replaces the per-slide code. Fleet and title slides use the same types.
3. **Web:** a per-system page that renders the same `View[]`, in the same order with the same titles:
   - the summary (6 tiles + top findings);
   - 13 sections;
   - the annex in collapsible blocks;
   - a print stylesheet.
   Charts are hand-written SVG: doughnut, bar (horizontal and vertical), line with threshold lines.
4. **Deck content fixes, done once in the views:**
   - With a single system:
     - no Fleet overview or Attention summary slide;
     - the title slide shows customer, period, overall status and finding counts;
     - failed files (today only on the Fleet overview slide) move to the title slide as a table, so they stay in the deck with one system.
   - No loose text lines: Errors (reboots, crashes), Security (NTP, TLS, MFA, services) and Hardware (disk/NVRAM summary) facts become tiles or key/value tables.
   - Uptime tile shows days, not the raw `uptime` string.
   - Perf axis shows short dates/times, not raw ISO.
   - Columns that are entirely n/a are dropped (e.g. MTree Pre-comp).
   - Title wording ("34 MTrees, 0 Warning").
   - Truncation note never overlaps the table.
   - Tile values are not underlined.
   - Hardware: no "n/a failed" when the count is unknown.
5. **Annex:**
   - `KEY=VALUE` and `Key: value` line runs become Field/Value tables.
   - Two-line column headers are parsed.
   - `-----` separators are dropped.
   - Remaining free text: see "Order of work".
   - Parser warnings stay: one warnings view per system closes its annex, in the deck and on the web (it replaces the web's separate warnings list).

## Non-goals

- No new findings rules or thresholds. Retention lock stays a fact (done, 088d3cf).
- No Excel redesign beyond what the annex change implies.
- No chart library, no router, no new runtime dependency.

## Anti-goals

- An unknown value is never stated as fact or shown green. The existing invariant holds in views too.
- No ASUP content leaves the browser. GitHub Pages stays static.
- The web never shows something the deck does not, and the reverse.

## Approaches considered

1. **Shared pure view layer (chosen).** One model, two thin renderers. Costs a refactor of `slides/*.ts`, but deck tests guard it, and every later fix lands in both media.
2. **Web reimplements the deck logic in React.** Quick start, but it duplicates ~2,000 lines and the two drift (violates DRY).
3. **Web embeds the generated deck (PPTX to images/PDF in browser).** No real interactivity, heavy, and the print/a11y story is poor.

## Model (decided shape; builder may adjust names)

```ts
type Level = FindingLevel | 'ok' | undefined          // undefined = unknown, never green
interface Tile { label: string; value: string; level: Level; link?: ViewKey }
interface Fact { label: string; value: string; level?: Level }
interface Table { headers: string[]; rows: string[][]; levels: Level[]; total: number; sheet?: string }
type Chart =
  | { kind: 'doughnut'; slices: { label: string; value: number; level: Level }[] }
  | { kind: 'bar'; horizontal: boolean; categories: string[]; series: Series[]; axis?: string }
  | { kind: 'line'; categories: string[]; series: Series[]; thresholds?: { label: string; value: number; level: Level }[]; axis?: string }
interface Series { name: string; values: number[]; level?: Level }
interface View {
  key: ViewKey; title: string; subtitle?: string
  tiles: Tile[]; charts: Chart[]; tables: Table[]; facts: Fact[]; notes: string[]
}
```

- Colors are semantic (`Level`, series role), never hex. Each renderer maps them to its theme.
- Truncation is a renderer concern: `Table.total` vs rows shown, and `sheet` for the pointer.

## Order of work

1. **Types and the generic pptx renderer.**
2. **Port the slide modules to view builders.** Apply the goal-4 fixes of each module while porting it, so each view is touched once. The web components are built in parallel, against the types only.
3. **Orchestration:** summary, title and fleet views, then `buildViews` drives the deck.
4. **Annex views and the web page,** in parallel.

Annex text that stays unstructured after table and key/value extraction is shown as a short plain paragraph, never in a monospace font. Sections that do not fit keep today's Excel pointer.

## Left to the builder

- Exact names.
- SVG chart internals.
- Tailwind classes.
- How tiles wrap on narrow screens.
- Test split.
