# Resilience & Health Extraction Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix the capacity projection, then extract the unused ASUP sections (protection, replication, immutability, storage, enclosure, network, history) and show them as visuals, resilience first.

**Architecture:** New pure fact extractors feed new `View`s built with the existing primitives (`Tile`, `Chart` incl. `lights` grid, `ViewTable` with `sheet`), so PPTX, Excel and the browser stay identical. Non-latest snapshots are reduced to small `SnapshotDigest`s at ingest so 800+ files fit in memory; series (capacity, compression, history) are built from digests.

**Tech Stack:** TypeScript strict, Vitest, Biome, i18next (fr/en/de/it JSON), pptxgenjs, SheetJS (`XLSX`), fflate.

**Spec:** `docs/superpowers/specs/2026-12-14-resilience-health-design.md`

## Global Constraints

- Strict TS + `noUncheckedIndexedAccess`, `import type`, no enums/namespaces. Biome: single quotes, no semicolons, 2 spaces, 100 cols. Tests next to source as `*.test.ts`.
- Path aliases `@/*`, `@engines/*`, `@utils/*`; use `@/types/...` (never `@types/*`).
- Engines are pure; Zod only at the parse boundary. Thresholds live in `THRESHOLDS` (`src/engines/findings/rules.ts`).
- Unknowns are never stated as fact: absent section / unparsable value → `undefined` in facts and "not provided" in views (`applyNotProvided`), never green/OK.
- Every new string exists in fr, en, de, it (`src/i18n/<lang>/*.json`); every new rule in `RULES` needs `rules.<id>.label` + `rules.<id>.condition` in all four, and its numbers pinned in `src/i18n/rules.test.ts`.
- No customer identifiers (hostnames, serials, mtree names, client hosts) in code, fixtures, tests, docs or commits. Fixtures synthetic only. `private/` is git-ignored: never read into docs, stage explicit paths only (never `git add .`/`-A`).
- Commit trailer: `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Use `git commit -F <file>`.
- Before PR: `npm outdated` empty, `npm audit` clean, typecheck + lint + `npm run test:run` + coverage ≥ 75 %. PR merged with `--merge`, never squash.
- Branch: `feat/resilience-health` (already created, spec committed).
- Deferred (spec §4.9, not in this plan): DDBoost clients chart, MESSAGES error counts, IPMI/cipher views.

## Review Focus

1. **Older/newer DD OS** (7.x vs 8.x) missing or renamed subsection → every extractor returns empty/`undefined`, views say "not provided", no finding fires. (Tasks 2, 3, 6, 7)
2. **Mtree with no matching replication context** → protection cell is "unknown", not "no"; matrix row not red on unknown alone. (Task 2, 6)
3. **Capacity series across a size step, with < 3 points in window, or flat** → positive slope on growing data, no projection (not 0) when too few points. (Task 1)
4. **Duplicate files** (same serial+epoch, or two files same day ~9 s apart) → one digest per day, last wins, no double count in history. (Task 4)
5. **Replication lag with unparsable sync-as-of, disabled context, or zero contexts** → lag `undefined`, no red finding, heatmap cell "unknown". (Tasks 2, 5, 6)

---

### Task 1: Capacity projection fix

**Files:**
- Modify: `src/types/facts.ts` (`CapacityPoint`, `Projection`), `src/engines/analytics/capacity.ts`, `src/engines/analytics/capacity.test.ts`, `src/engines/analyze.ts`, `src/engines/findings/rules.ts` (`THRESHOLDS`), `src/engines/views/capacity.ts` (trend chart), `src/i18n/*/capacity.json`

**Interfaces:**
- Produces: `CapacityPoint { date: string; usedGiB: number; sizeGiB: number; exact: boolean }` (`exact` = size read from SERVER USAGE of a real snapshot; backfill from in-file consumption tables is `exact: false`, using the first snapshot's size).
- Produces: `buildCapacitySeries(inputs: { weekly: ConsumptionPoint[]; daily: ConsumptionPoint[]; usage?: { date: string; usedGiB: number; sizeGiB: number } }[]): CapacityPoint[]`
- Produces: `projectCapacity(series: CapacityPoint[], sizeGiB: number): Projection | undefined`; `Projection` gains `expansions: { date: string; fromGiB: number; toGiB: number }[]` and `windowDays: number`.
- Produces: `THRESHOLDS.projectionWindowDays = 90`, `THRESHOLDS.expansionMinPct = 2` (size step smaller than 2 % is noise, not an expansion).

- [ ] **Step 1: Write failing tests** in `capacity.test.ts` with synthetic series:
  - `positive slope across an expansion`: points used 700k→760k GiB, size steps 1_037_000→1_217_000 midway → `slopeGiBPerDay > 0` and `expansions.length === 1`.
  - `window never crosses the last expansion`: `fromDate` of projection ≥ expansion date.
  - `fewer than 3 exact points in window → undefined`.
  - `backfill points (exact:false) are charted but excluded from the regression`.
  - `size step under expansionMinPct is not an expansion`.
- [ ] **Step 2: Run** `npm run test:run -- src/engines/analytics/capacity.test.ts` → FAIL.
- [ ] **Step 3: Implement** the signatures above. Series keyed by date (last wins). Regress `usedGiB` over `[lastDate - windowDays, lastDate]` ∩ points after the latest expansion ∩ `exact`. `date80/90/Full` computed from the fitted line against the **current** `sizeGiB`, as today.
- [ ] **Step 4: Update `analyzeSystem`** to pass `usage: { date, usedGiB, sizeGiB }` from `facts.capacity` (field names `usedGiB`, `sizeGiB` already exist in `CapacityNow`).
- [ ] **Step 5: View.** In `capacityTrendView` plot used GiB (not avail), add the size line as a dashed `Series`, and one note per expansion (`capacity.expansionNote` with date and old→new size). Add the key to fr/en/de/it `capacity.json`; update the existing `capacity.slope` caption to state the window ("last {days} days").
- [ ] **Step 6: Run** `npm run test:run` → PASS (fix any existing view/pptx snapshot that encoded the old slope). Run `npm run typecheck`.
- [ ] **Step 7: Manual check on the real zip** (never committed): `npm run deck -- private/elysium/asupzip/*.txt --out /tmp/x.pptx` is too big for argv; instead `npm run dump` the latest file plus a loop over every 30th file. Confirm slope sign matches used-space growth over the last 90 days. Record the numbers in the task report, not in git.
- [ ] **Step 8: Commit** `fix: capacity projection regresses used space, window stops at expansions` (explicit paths).

---

### Task 2: Resilience fact extractors

**Files:**
- Modify: `src/types/facts.ts`, `src/engines/facts/mtrees.ts`, `src/engines/facts/security.ts` (`extractReplication` stays), `src/engines/facts/index.ts`
- Create: `src/engines/facts/replication.ts`, `src/engines/facts/replication.test.ts`, `src/engines/facts/protection.ts`, `src/engines/facts/protection.test.ts`
- Create: `src/test/fixtures/asup-resilience.txt` (synthetic, DD OS 8.x shape), `src/test/fixtures/asup-resilience-7x.txt` (synthetic, 7.x: only the subsections 7.x has; others absent)

**Interfaces:**
- Produces in `types/facts.ts`:
  - `Mtree` gains `quotaSet?: boolean`, `replicated?: boolean | 'unknown'`, `lockMode?: 'governance' | 'compliance' | 'none'`.
  - `ReplicationDetail { throttle?: { scheduled: boolean; limit: string }; rows: { ctx: number; date: string; preCompKB?: number; networkKB?: number; syncAsOf?: string; lagHours?: number }[] }`
  - `Immutability { governanceMtrees?: number; complianceMtrees?: number; complianceState?: string; cloudTier?: boolean }`
  - `Facts` gains `replicationDetail?: ReplicationDetail`, `immutability?: Immutability`.
- Produces: `extractReplicationDetail(snap: AsupSnapshot): ReplicationDetail | undefined`, `extractImmutability(snap: AsupSnapshot): Immutability | undefined`, `extractProtection(snap: AsupSnapshot, repl: ReplicationContext[]): Mtree[]` (enriches `extractMtrees` output; join mtree↔context on `destination`/source path, `'unknown'` when a context has no usable path).

- [ ] **Step 1: Fixtures.** Hand-write the subsections using the real column layouts: `Replication Detailed History` (header rows `Date Time CTX Pre-Comp (KB) Written … Replicated (KB) Network … Sync-as-of Time`, first row carries date+time, following rows only CTX), `Replication Throttle`, `Snapshots Summary:` (`Mtree Name, Total, Not Expired, Expired, …`), `Quota Show All` (`Mtree, Pre-Comp (MiB), Soft-Limit, Hard-Limit`, `none` = unset), `RETENTION LOCK COMPLIANCE USAGE` (`Governance: n`, `Compliance: n`), `System Compliance Status`, `Cloud Status` (`Cloud feature is disabled.`). Use invented names (`/data/col1/mtree-a` …). The 7.x fixture omits `Quota Show All` and the lock-usage block.
- [ ] **Step 2: Write failing tests** (one file per extractor):
  - `replication.test.ts`: lag computed as (history row time − syncAsOf) in hours; carry-forward of date/time to continuation rows; unparsable sync-as-of → `lagHours undefined`; 7.x fixture → `undefined`; throttle "No scheduled throttle times." + `unlimited` → `scheduled false`.
  - `protection.test.ts`: `/data/col1/mtree-a` governance+replicated+snapshots 3 → `lockMode 'governance'`, `replicated true`; mtree with no matching context → `'unknown'`; quota `none/none` → `quotaSet false`; 7.x fixture → `quotaSet undefined` (not `false`).
- [ ] **Step 3: Run** → FAIL.
- [ ] **Step 4: Implement** the signatures. Reuse `findSubsection`, `num`, table helpers from `lookup.ts`; do not re-parse tables by hand if `Subsection.tables` already covers the layout. Wire into `extractFacts` and `extractMtrees` callers.
- [ ] **Step 5: Run** `npm run test:run -- src/engines/facts` → PASS; `npm run typecheck`.
- [ ] **Step 6: Commit** `feat: extract replication detail, immutability and protection facts`.

---

### Task 3: Health fact extractors

**Files:**
- Modify: `src/types/facts.ts`, `src/engines/facts/hardware.ts`, `src/engines/facts/capacity.ts`, `src/engines/facts/index.ts`
- Create: `src/engines/facts/network.ts`, `network.test.ts`; extend `hardware.test.ts`, `capacity.test.ts`
- Modify fixtures from Task 2 (add subsections below)

**Interfaces:**
- Produces in `types/facts.ts`: `Disk` gains `failureCount?: number`; `Enclosure` gains `fans?: string`, `psus?: string`, `tempC?: number`, `controller?: string`; new `NetworkTopology { aggregates: { name: string; members: string[]; mode?: string }[]; failovers: { name: string; members: string[] }[]; neighbors: { port: string; chassisId?: string; sysName?: string }[]; errors: { port: string; counter: string; value: number }[] }`; `FileAge { totalFiles?: number; buckets: { age: string; files: number; spaceGiB: number }[] }`; `Cleaning { schedule?: string; throttlePct?: number }`; `MemorySummary { totalMiB?: number; availableMiB?: number }`.
- `Facts` gains `network?: NetworkTopology`, `fileAge?: FileAge`, `cleaning?: Cleaning`, `memory?: MemorySummary`.
- Produces: `extractNetworkTopology(snap): NetworkTopology | undefined`, `extractFileAge`, `extractCleaning`, `extractMemory` (each `(snap: AsupSnapshot) => T | undefined`), and `extractEnclosures` enriched from `Enclosure Show Stats` / `Controllers`.

- [ ] **Step 1: Fixtures** add synthetic `Net Aggregate Show`, `LLDP Information`, `Ethtool Summary`, `Enclosure Show Stats 2`, `Disk Show Failure History`, `File Distribution` (`N files in M directories`, age table), `Filesystem Cleaning Configuration` (`scheduled to run "Tue" at "0600"`, `50 Percent Throttle`), `System Memory Summary`.
- [ ] **Step 2: Write failing tests**, e.g. `network.test.ts`: aggregate with members `ethA`,`ethB` and LLDP chassis equal for both → `neighbors` expose the same `chassisId`; ethtool counter parsed to `{port:'ethA', counter:'rx_errors', value:7}`; missing LLDP → `neighbors: []` (not an error); `extractFileAge` returns 5 buckets summing to `totalFiles`; `extractCleaning` → `schedule 'Tue 06:00'`, `throttlePct 50`; every extractor returns `undefined` on the minimal fixture.
- [ ] **Step 3: Run** → FAIL. **Step 4: Implement**. **Step 5: Run** facts tests + typecheck → PASS.
- [ ] **Step 6: Commit** `feat: extract storage, enclosure, network, file-age and cleaning facts`.

---

### Task 4: SnapshotDigest and bounded-memory ingest

**Files:**
- Create: `src/engines/digest.ts`, `src/engines/digest.test.ts`
- Modify: `src/types/asup.ts` (`SystemHistory`), `src/engines/ingest.ts`, `src/engines/ingest.test.ts`, `src/engines/analyze.ts`, and every other user of `history.snapshots` (find with `grep -rn "\.snapshots" src --include='*.ts'`: update or remove each)

**Interfaces:**
- Produces in `types/asup.ts`:
  - `SnapshotDigest { date: string; epoch: number; version: string; uptimeDays?: number; sizeGiB?: number; usedGiB?: number; totalFactor?: number; alertCount: number; mtrees: { path: string; sizeGiB?: number; factor7d?: number }[]; replLag: { ctx: number; lagHours?: number }[]; reallocated: { disk: string; sectors: number }[]; consumption: { weekly: ConsumptionPoint[]; daily: ConsumptionPoint[] } }`
  - `SystemHistory { serial: string; digests: SnapshotDigest[]; latest: AsupSnapshot }` (replaces `snapshots`).
- Produces: `digestSnapshot(snap: AsupSnapshot): SnapshotDigest` (pure, uses `extractFacts` pieces).

- [ ] **Step 1: Write failing tests.** `digest.test.ts`: digest of the rich fixture has `date` (local day), `usedGiB === facts.capacity.usedGiB`, JSON size < 20 kB. `ingest.test.ts`: `ingestAsups` of N=50 synthetic copies (varying epoch) yields `digests.length === 50` and exactly **one** snapshot object retained (assert `latest` only; no property holds the others); two files with equal `(serial, epoch)` → one digest; two files same local day → one digest per day, later epoch wins.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** `digestSnapshot`; in `ingestAsups`, digest each parsed snapshot immediately and keep only the max-epoch raw snapshot per serial, dropping the previous one when a newer arrives. Inputs of `ingestAsups` stay `{name, bytes}[]` (the caller's bytes are the browser's concern; document in a code comment that the UI should feed files in batches, then check `useIngest` for a safe batch loop in Step 5).
- [ ] **Step 4: Update `analyzeSystem`** to build `capacitySeries` and `compressionTrend` from `history.digests`; `facts` still from `history.latest`.
- [ ] **Step 5: `src/hooks/useIngest.ts`**: ensure files are read and ingested sequentially in bounded batches so raw bytes of consumed files are released; add a test or, if the hook has no test harness, note the loop in the PR description.
- [ ] **Step 6: Run** `npm run test:run`, `npm run typecheck` → PASS. **Step 7: Commit** `feat: reduce history to digests, keep one raw snapshot per system`.

---

### Task 5: Findings

**Files:**
- Modify: `src/engines/findings/rules.ts`, `src/engines/findings/evaluate.ts`, `src/engines/findings/evaluate.test.ts`, `src/i18n/{fr,en,de,it}/rules.json`, `src/i18n/rules.test.ts`, `docs/adr/0003-findings-catalogue.md`

**Interfaces:**
- Consumes: Task 2/3 facts, Task 4 digests (`SystemAnalysis` gains `history: { replLagByDay: …, reallocatedTrend: … }` only if a rule needs it; otherwise rules read `facts`).
- Produces `THRESHOLDS`: `replLagOrangeH: 24`, `replLagRedH: 72`, `cleaningBehindPct: 15`, `incompressibleRatio: 0.95`, `incompressibleMinGiB: 1024`. New `RULES` ids: `protection.unprotectedMtree`, `replication.lag`, `immutability.none`, `network.singleSwitchAggregate`, `disk.sectorTrend`, `capacity.cleaningBehind` (orange/red per spec §5), `replication.incompressible` (info → rendered orange-less: if `FindingLevel` has no `info`, drop this rule and keep it as a chart-only note; decide in Step 1 and record in ADR 0003).

- [ ] **Step 1: Write failing tests** in `evaluate.test.ts` (synthetic `Facts`): unprotected mtree (lock none, replicated false, snapshots 0) → orange; same mtree with `replicated 'unknown'` → **no** finding; lag 25 h → orange, 80 h → red, `undefined` → none, disabled context → none; 0 locked mtrees with lock data present → orange, lock data absent → none; two aggregate members same `chassisId` → orange, missing LLDP → none; cleanable/used 16 % → orange.
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** rules reading only facts; reuse `add(...)`. **Step 4:** add label+condition for each id in all four `rules.json` and pin the new numbers in `rules.test.ts`.
- [ ] **Step 5: Run** `npm run test:run -- src/engines/findings src/i18n` → PASS. **Step 6: Commit** `feat: resilience and health findings`.

---

### Task 6: Resilience views (matrix, replication, immutability)

**Files:**
- Create: `src/engines/views/resilience.ts`, `src/engines/views/resilience.test.ts`
- Modify: `src/engines/views/keys.ts`, `src/engines/views/build.ts` (`DETAIL_VIEWS`), `src/engines/views/types.ts` (`ViewKind` follows `DetailKey`), `src/i18n/*/health.json` (or new `resilience.json` registered in `src/i18n/index.ts` for all four langs)

**Interfaces:**
- Consumes: `Facts.mtrees` (Task 2), `Facts.replicationDetail`, `Facts.immutability`, digests' `replLag`.
- Produces: `protectionView`, `replicationDetailView`, `immutabilityView`, each `ViewBuilder`. New `DetailKey`s `protection`, `replicationDetail`, `immutability`, inserted **right after `identity` and `value`** in `DETAIL_KEYS` (resilience before health).
- Matrix = `Chart` `kind: 'lights'`, `cols: [lock, replica, snapshot, quota, dedup7d]`, one row per mtree, cell tone: yes `ok`, no `orange`, unknown `unknown`; row label `link` to the Excel tab. Row red-flag (`Tile` tone `red`) only when lock none ∧ replica false ∧ snapshots 0 (all three known).
- Lag heatmap = `lights` with rows = contexts, cols = last N days (N = 14) from digests; efficiency = `bar` chart, categories contexts, series network vs pre-comp.
- Excel tabs via `ViewTable.sheet`: `'Protection'`, `'Replication detail'`, `'Immutability'`.

- [ ] **Step 1: Write failing tests**: matrix row for a fully unprotected mtree has tone `red`; an `'unknown'` replica cell has tone `unknown` and the row is not red; header tile text uses `t('resilience.unprotected', {n, m})`; replication view with no detail returns the "not provided" notes (via `applyNotProvided`), not empty charts; all four languages resolve every new key (`createT(lang)(key) !== key`).
- [ ] **Step 2: Run** → FAIL. **Step 3: Implement** the views and i18n keys. **Step 4:** run view tests + `src/engines/export` tests (new slides must pass the PPTX layout/truncation checks; cap matrix rows at the existing max-rows constant and put the rest in the Excel tab with the standard truncation note).
- [ ] **Step 5: Commit** `feat: resilience views (protection matrix, replication detail, immutability)`.

---

### Task 7: Health views (storage, enclosure, network)

**Files:**
- Create: `src/engines/views/storage.ts`, `storage.test.ts` (storage + enclosure + network builders in one file ≤ 250 lines, else split `network.ts`)
- Modify: `keys.ts`, `build.ts`, i18n json (4 langs)

**Interfaces:**
- Produces `ViewBuilder`s `storageTrendView` (line chart: reallocated sectors over time for the 5 worst disks, from digests `reallocated`; failure-history table), `enclosureView` (`lights`: enclosure × fans/PSU/temperature/controller), `networkTopologyView` (table port → switch, aggregate members; `bar` of ethtool error counters). `DetailKey`s `storageTrend`, `enclosure`, `networkTopology`, placed after `hardware`.
- Excel tabs: `'Storage trend'`, `'Enclosures'`, `'Network topology'`.

- [ ] **Step 1: Write failing tests**: worst-5 selection by latest sectors (ties stable); a disk with a single digest point renders as a point, no slope claimed; aggregate whose members share one chassis → row tone `orange`; no LLDP → table says not provided; enclosure with `fans undefined` → `unknown` cell.
- [ ] **Step 2–4:** run → FAIL, implement, run → PASS (views + export tests). **Step 5: Commit** `feat: storage, enclosure and network health views`.

---

### Task 8: Capacity extras and history views

**Files:**
- Create: `src/engines/views/history.ts`, `history.test.ts`
- Modify: `src/engines/views/capacity.ts`, `keys.ts`, `build.ts`, i18n json (4 langs)

**Interfaces:**
- Produces `ViewBuilder`s `fileAgeView` (bar histogram of age buckets + cleaning-vs-cleanable tiles + memory tile), `historyView` (timeline table: OS upgrades from `digest.version` changes, reboots from `uptimeDays` drops, alert count line; stacked-area substitute: `line` chart of top-5 growing mtrees by `digest.mtrees[].sizeGiB`; compression drift per mtree = `line`). `DetailKey`s `fileAge` (after `capacityTrend`), `history` (last before `attention`). Excel: `'File age'`, `'History'`.

- [ ] **Step 1: Write failing tests**: version change between two digests produces one "upgrade" row with both versions; `uptimeDays` decreasing → one reboot row; a single digest → history view reports "not provided" for timelines (no fabricated events); top-5 growers ordering by delta not by absolute size.
- [ ] **Step 2–4:** run → FAIL, implement, run → PASS. **Step 5: Commit** `feat: file-age, cleaning and history views`.

---

### Task 9: End-to-end, docs, delivery gate

**Files:**
- Modify: `src/test/deck.test.ts`, `src/test/stress.test.ts` (if fixtures change), `src/engines/export/xlsx/build.test.ts`, `docs/adr/` (new `0005-snapshot-digests.md`), `CLAUDE.md` (pointer only if a new top-level doc is added), `src/i18n/length.test.ts` expectations if the new labels exceed limits

- [ ] **Step 1: Test** a full deck + workbook from `asup-resilience.txt`: slide order is title → summary → identity → value → protection → replicationDetail → immutability → … → hardware → storageTrend → enclosure → networkTopology → … → fileAge → history → attention; every new Excel tab exists with ≥ 1 row; PPTX has no placeholder/overflow failures (existing `layout`/`render` tests).
- [ ] **Step 2: Stress** — extend `stress.ts` to ingest 300 synthetic files and assert heap growth bounded (e.g. `process.memoryUsage().heapUsed` delta < 300 MB) and result `digests.length === 300`.
- [ ] **Step 3: ADR 0005** — digest decision, rejected alternative (keeping raw snapshots), consequences (history views read digests only).
- [ ] **Step 4: Real-zip run** (local only, nothing committed): build a deck for the user's 825-file archive via the CLI in directory mode if supported, else a script in the scratchpad that feeds files in batches. Compare against the raw ASUP: growth sign, matrix counts (lock/snapshot/replica per mtree), lag heatmap for two contexts, slide 2 tile row. Fix the slide-2 tile labels if misaligned (spec §10) and the "up since install" wording.
- [ ] **Step 5: Gates** — `npm run typecheck`, `npm run lint`, `npm run test:coverage` (≥ 75 %), `npm outdated` empty (bump all, re-run), `npm audit` clean.
- [ ] **Step 6: Commit** (explicit paths), push, open PR (body ends with the Claude Code line), merge with `--merge`.
