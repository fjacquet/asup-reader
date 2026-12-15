# Result page structure — design (short)

## Intent and why

A colleague's asset report (single HTML, grouped sections, sticky table of contents, header band)
reads better than our flat result page. The owner wants that look and that section coverage on the
result page of the app.

## Approaches

- **A. Restructure the result page (UI only). Picked by the owner.** Group the existing views under
  section groups, add a header band and a grouped nav.
- B. A + standalone HTML export (new `engines/export/html`). Later, once the section plan is fixed;
  it becomes a walk over `View[]`.
- C. HTML export only. Rejected: leaves two different presentations.

## Goals

- Views grouped under 6 groups: Overview, Health, Capacity, Workloads, Security and protection,
  Hardware. Each group is a foldable block with an anchor.
- Header band per system: hostname, model, serial, DDOS version, generation date.
- Nav (left, sticky): per system, one link per group; expand/collapse all kept. Print opens all.
- A group with no view for a system is not rendered and has no nav link.

## Non-goals / anti-goals

- No new views or facts in this change. New sections (firmware status, cleaning, ASUP calendar,
  DDBoost, services, licenses, memory/PCI) are separate lots, one at a time, each through the
  same `View` model.
- No peer comparison, CVE-by-version lookups or hand-typed notes: they need a database or network
  (ADR-0001).
- PPTX, XLSX and CLI output unchanged: slide order and `View` ids stay as they are.

## Constraints

- Engines pure; the grouping is data (`DetailKey` → group), no component logic.
- View ids stay `s{n}-{key}` so deep links, `Tile.link` and the print/reveal handlers keep working.
- Strict TS, Biome, i18n keys in fr/en/de/it (`ui.nav.*`), coverage gate 75%.

## Design

- `src/engines/views/keys.ts`: add `GROUPS` and `groupOf: Record<DetailKey, Group>` (summary is
  Overview). Total over `DetailKey`, so a new key fails typecheck until it is placed.
  Proposed mapping (my call, adjustable):
  - Overview: summary, identity, value, attention, fifer
  - Health: errors, diskPerf, history, replication, replicationDetail, concerns
  - Capacity: capacityNow, capacityTrend, storageTrend, mtree, fileAge
  - Workloads: perf
  - Security and protection: security, cyber, immutability, protection, cve
  - Hardware: hardware, enclosure, networkTopology
- `Dashboard.tsx`: per system, render a header band, then each group's `ViewSection`s inside a
  group `<details>`. Fleet and title views stay on top, annex at the end.
- Nav lists groups under each hostname; hash reveal opens the group and the section.
- Order inside a group follows the deck order (stable).

## Verification

- Unit test: every `DetailKey` has a group; grouping keeps deck order; empty groups dropped.
- Component test: nav links match rendered groups; hash jump into a folded group opens it.
- Visual check in the browser with a synthetic fixture; no file from `private/`.

## Left to the builder

Header band styling, group icons or none, exact i18n wording, whether `title` view folds into
the first system's header.
