# Resilience & health extraction — Design

Date: 2026-12-14
Status: draft, pending approval
Builds on: `2026-12-11-asup-reader-design.md`, `2026-12-12-shared-views-design.md`,
`2026-12-13-visual-deck-design.md`, ADR 0003 (findings catalogue).

## 1. Intent

A real 825-file ASUP history (one DD9900, ~2 years, 2.5 GB) produced a 14-slide deck that uses a
small part of what each ASUP holds. The audience is the customer's **resilience team**
(see memory: deck audience). They ask: *can I recover, how fast does data leave the site, is the
box healthy, when do I run out of space?* Today the deck answers the last one wrongly and the
first ones barely.

This change does two things, in one delivery (approach A, chosen by the user):

1. **Fix** the capacity projection (customer-facing wrong number).
2. **Extract** the high-value ASUP sections that are only dumped raw in the annex, and show them
   **visually** (matrix, heatmap, bars, trend lines, timelines), resilience first, then health.

Lead order, as chosen: **resilience → health → capacity → history**.

## 2. Goals / non-goals / anti-goals

**Goals**
- Correct the capacity slope/date projection (§3).
- New resilience views: protection matrix, replication detail, immutability posture (§4.1–4.3).
- New health views: storage trends, enclosure, network topology (§4.4–4.6).
- New history views from all files: upgrades, reboots, top growers, compression drift (§4.7).
- New findings in the catalogue (§5), each with a visual and an Excel tab.
- fr / en / de / it for every new string; PPTX, Excel, browser and CLI stay identical.

**Non-goals**
- No written recommendations (tool supplies facts and thresholds only, as before).
- No new input formats; Fifer path unchanged. No cloud-tier/VTL/NDMP/CIFS detail views.
- No rendering of images in the engine; charts use the existing `Chart`/`Tile`/`DataTable`
  primitives (heatmap = coloured table cells).

**Anti-goals**
- A finding that is **absent from the ASUP must never read as OK**. Missing section or empty
  parse → "not provided" (existing `applyNotProvided`), never green.
- No customer identifiers (hostnames, serials, mtree names, client hosts) in docs, fixtures,
  tests or commits. All fixtures synthetic.
- Browser must not hold 825 × 3 MB of text (§6).

## 3. Capacity fix (ships inside this change)

Root cause, verified on the real data: `buildCapacitySeries` keeps only *available* GiB per date;
`projectCapacity` derives used = **current size − old available**. The pool was expanded
(~1.04 M → ~1.22 M GiB, mid-2025), so every pre-expansion point is overstated by the size delta
and the regression slope goes negative (-300.9 GB/day shown, while used rose 568k → 833k GiB in
five months).

Fix:
- `CapacityPoint` carries `usedGiB` and `sizeGiB` per date (weekly/daily consumption tables and
  the SERVER USAGE row all expose both; derive used = size − avail at the source, not at the end).
- Regress **used** over a **recent window** (default last 90 days, and never across a size
  change: cut the window at the latest expansion). Window length is a constant in `THRESHOLDS`.
- Chart marks expansions (size steps) with a vertical marker + label.
- If < 3 points in the window → no projection, shown as "not provided".
- Sawtooth (cleaning) is expected; R² is shown in the Excel tab, not on the slide.

## 4. New views

Each view = one slide (or two) + one Excel tab, built in `src/engines/views/*` with the shared
`View` type, so PPTX/Excel/browser stay in lockstep.

### 4.1 Protection matrix (headline slide)
Source: `Mtree List`, `Mtree Retention-lock Status`, `Snapshots Summary`, `Quota Show All`,
`Replication Status` (contexts → mtree), `Mtree Show Compression`.

```
mtree          lock   replica  snapshot  quota  dedup 7d
mtree-a        GOV    ●        3         set    14.2x
mtree-b        —      —        0         —       1.1x   ← red row
mtree-c        —      ●        0         —       9.8x
```
Coloured cells; row red when **no lock, no replica, no snapshot**. Header tile: "N of M mtrees
unprotected". Mtree↔context join on the replication source path; unmatched = "unknown", not "no".

### 4.2 Replication detail
Source: `Replication Detailed History`, `Data Transferred over 24hr`, `Replication Throttle`,
`Replication Status`.
- **Lag heatmap**: context (rows) × day (columns), colour = sync-as-of lag, from all files.
- **Efficiency bars** per context: network KB vs pre-comp KB (ratio ≈ 1.0 flags
  already-compressed/encrypted source, a customer-actionable fact).
- Tiles: throttle (unlimited / scheduled), disabled contexts count.

### 4.3 Immutability posture
Source: `RETENTION LOCK COMPLIANCE USAGE`, `System Compliance Status`, `CLOUD TIER INFORMATION`.
Tile row: governance mtrees, compliance mtrees, compliance state, cloud tier on/off.

### 4.4 Storage health
Source: `Disk Show Failure History`, `Disk Show Reliability-Data`, `Disk Read Error History`,
`SSM Disk SMART Data`, `SSM Fault Mgmt Events`.
Line chart: reallocated sectors over time for the worst disks (slope per disk); failure-history
timeline. Existing disk tables stay.

### 4.5 Enclosure
Source: `Enclosure Show Stats`, `Enclosure Show Controllers`. Table with coloured cells:
fans, PSUs, temperature, controller state per enclosure.

### 4.6 Network topology
Source: `Net Aggregate Show`, `Net Failover Show`, `LLDP Information`, `Ethtool` per interface.
Port → switch table; **both members of an aggregate on the same switch chassis = single point of
failure** (orange). Ethtool error counters as bars.

### 4.7 History (multi-file)
From the digest series (§6): OS upgrade dates (VERSION changes), reboots (uptime drops),
top-N mtree growth (stacked area), compression drift per mtree, alert count over time.

### 4.8 Capacity extras
`File Distribution` age histogram; cleaning schedule (day/time/throttle) vs cleanable GiB
("is cleaning keeping up?"). Memory summary tile (available / total, load average).

### 4.9 Out of this change (candidates, only if cheap)
DDBoost top clients bar chart; MESSAGES ERROR counts by component; IPMI users and cipher list.
Dropped first if scope slips; each is independent.

## 5. Findings (extend ADR 0003; thresholds in `THRESHOLDS`)

| id | Rule | Level |
|---|---|---|
| `unprotectedMtree` | ≥ 1 mtree with no lock, no replica, no snapshot | orange |
| `replicationLag` | sync-as-of lag > 24 h (orange), > 72 h (red) | orange/red |
| `noImmutability` | 0 locked mtrees | orange |
| `singleSwitchAggregate` | aggregate members share one LLDP chassis | orange |
| `sectorTrend` | reallocated sectors rising over the window on a disk | orange |
| `cleaningBehind` | cleanable > 15 % of used | orange |
| `replicationIncompressible` | network/pre-comp ≥ 0.95 on a context > 1 TiB | info |

Levels and numbers are proposals; the existing red/orange/info semantics apply. Each rule needs
fr/en/de/it label + explanation, and a "not provided" path.

## 6. Architecture notes

- **Memory.** `ingestAsups` currently keeps every parsed `AsupSnapshot` (raw sections) for all
  files; at 825 × 3 MB that cannot live in a browser tab. New step: at ingest, reduce each
  non-latest snapshot to a small **`SnapshotDigest`** (date, version, uptime, size/used,
  per-mtree dedup + size, per-context lag, per-disk reallocated, alert count) and drop the raw
  text. Only the latest snapshot stays whole. Dedup key stays `(serial, epoch)`.
- `analyzeSystem` consumes digests for series (capacity, compression, history) instead of
  re-extracting facts per raw snapshot.
- New fact extractors live in `src/engines/facts/` next to existing ones (pure, Zod at the parse
  boundary only); new views in `src/engines/views/`; keys registered in `keys.ts`.
- Two ASUPs ~9 s apart on the same day exist in the data (different epoch, near-identical):
  the series is keyed by **day** (existing behaviour), last wins.
- ASUP format drift: the data spans DD OS 7.10 and 8.3. Every new extractor must tolerate
  missing/renamed subsections (→ "not provided"), and gets a fixture per version family.

## 7. Approaches considered

- **A. One big pass (chosen by the user).** Fix + all extraction + all views in one delivery.
  Risk: large PR and 4-language strings at once. Mitigation: build in the plan's task order
  (fix → digest → extractors → views → findings → i18n/Excel), commit per task, review the
  branch as a whole.
- B. Fix as its own PR, then one PR per slice. Safer to review; rejected by the user.
- C. Slices only, fix inline. Wrong number lives longer; rejected.

## 8. Testing & verification

- Unit tests next to source, synthetic fixtures only (one DD OS 7.x-shaped, one 8.x-shaped).
- Capacity regression test: series with a size step must give a positive slope and a window
  that does not cross the expansion.
- View tests per slide: matrix rows/colours, "not provided" paths, 4-language label presence.
- Memory test: ingest of N synthetic files keeps only one raw snapshot.
- Manual check on the real zip via `npm run deck` from `private/` (never committed); compare
  growth sign, lag heatmap, matrix against the raw ASUP numbers.
- Gates: typecheck, lint, tests, coverage ≥ 75 %, `npm outdated` empty, `npm audit` clean.

## 9. Left to the builder

Exact digest field list (§6), chart choice per view within existing primitives, final threshold
numbers (§5), slide order details inside "resilience / health" blocks, whether §4.9 fits.

## 10. Open items (verify during build)

- Slide 2 status tile row (`0 / 23`, `n/d`, `0 / 31`, `0 / 40`): confirm label/value alignment
  in `summaryView`; fix wording if it is only unclear.
- "Up since <install date>" next to "151 days": availability-since-install vs uptime-since-boot;
  wording fix only.
