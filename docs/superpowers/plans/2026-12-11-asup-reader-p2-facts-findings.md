# asup-reader P2 — Facts, Analytics & Findings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn each parsed `AsupSnapshot` into typed **facts** (capacity, value, MTrees, alerts, hardware, network, security, replication, performance), compute **analytics** (capacity series + projection, compression trend) over a `SystemHistory`, and evaluate the **findings catalogue** (orange/red rules), visible through `asup-dump --findings`.

**Architecture:** `src/engines/facts/<domain>.ts` — pure `extract*` functions reading subsections via `lookup.ts` helpers; `src/engines/analytics/` — series + projection; `src/engines/findings/` — rule table + evaluator; `src/engines/analyze.ts` — `analyzeSystem(history, now)` glue. All shared shapes in `src/types/facts.ts`, written once in Task 1 so Tasks 2–9 run **in parallel** on disjoint files.

**Tech Stack:** as P1 (TypeScript strict, Vitest, Zod not needed here, tsx CLI).

**Spec:** `docs/superpowers/specs/2026-12-11-asup-reader-design.md` §5.2 (specific parsers), §5.3 (analytics), §5.4 (findings catalogue). P1 follow-ups: `docs/superpowers/plans/2026-12-11-asup-reader-p1-followups.md`.

## Global Constraints

- Engines pure and browser-safe: no `node:*` imports outside tests and `src/cli`. No network.
- `private/` never read by implementers or tests. The only real-format test data is `src/test/fixtures/asup-rich.txt` (anonymised, trimmed DD OS 8.3.1.20 ASUP, column widths preserved). Load it in tests with `readFileSync(new URL('../../test/fixtures/asup-rich.txt', import.meta.url), 'utf8')` then `parseAsup('asup-rich.txt', text)`. Do not edit the fixture (Task 1 commits it as is).
- Imports: aliases with sub-path (`@engines/...`, `@/types/...`); same-folder `./x` allowed. `@types/*` is unusable (TS6137).
- Strict TS + `noUncheckedIndexedAccess`, no `!`, `import type`, no enums/namespaces, Biome style, tests next to source.
- **Numbers:** strip thousands commas, `%`, trailing `x`; `-` or empty → `undefined`. Never `NaN` in output.
- **Fixed-width overflow (P1 follow-up M2):** real rows overflow their columns (e.g. daily consumption `Ovhd 15120039`, performance `20447.05/`). Specific parsers of whitespace-token tables split on `/\s+/` or use a regex, not `parseTables` slices, wherever every cell is a single token.
- Facts are **facts**: no judgement in extractors. Levels/thresholds live only in `src/engines/findings/rules.ts`.
- Each extractor returns `undefined` / `[]` when its subsection is absent — never throws.
- Before the PR (Task 10): `npm outdated` empty, `npm audit` clean (project rule).

## Review Focus

1. **Subsection absent** (older DD OS, trimmed ASUP) → extractor returns `undefined`/`[]`, `analyzeSystem` still returns findings for what exists. Test in Task 10 (`asup-minimal.txt` through `analyzeSystem`).
2. **Overflowing / glued cells** (`20447.05/`, `15120039 15219421`) → exact values, no shifted columns. Tests in Tasks 2 and 8.
3. **Empty table** (Alerts History header + separators, no rows) → `[]`, not a row of empty strings. Test in Task 4.
4. **Clock-relative rules** (certificate expiry, projection) evaluated against an injected `now`, never `Date.now()` inside engines. Test in Task 9.
5. **Huge negative consumption days** (cleaning: `Consumed -90244`) must not break projection (regression on availability, not on consumed). Test in Task 7.

---

### Task 1: Types, lookup helpers, fixture commit

**Files:**
- Create: `src/types/facts.ts`, `src/engines/facts/lookup.ts`, `src/engines/facts/lookup.test.ts`
- Commit: `src/test/fixtures/asup-rich.txt` (already on disk, untracked — stage it unchanged)
- Modify: remove the dead `@types/*` alias from `tsconfig.app.json`, `tsconfig.node.json`, `tsconfig.test.json`, `vitest.config.ts` (P1 follow-up)

**Interfaces — Produces** (`src/types/facts.ts`, exact):

```ts
export interface CapacityNow { sizeGiB: number; usedGiB: number; availGiB: number; usedPct: number; cleanableGiB?: number; preCompGiB?: number }
export interface CompWindow { preCompGiB?: number; postCompGiB?: number; globalFactor?: number; localFactor?: number; totalFactor?: number }
export interface Compression { preCompGiB?: number; postCompGiB?: number; totalFactor?: number; reductionPct?: number; last24h?: CompWindow; last7d?: CompWindow }
export interface Availability { since?: string; systemPct?: number; systemExclControlledPct?: number; fsPct?: number; fsExclControlledPct?: number }
export interface ConsumptionPoint { date: string; availableGiB: number; consumedGiB: number; dataGiB: number; replGiB: number; ovhdGiB: number; cleanedGiB: number }
export interface LicenseEntry { feature: string; capacity: string; type: string; state: string; expiration: string }
export interface Licenses { activeTierTiB?: number; entries: LicenseEntry[] }
export interface Mtree {
  path: string; preCompGiB?: number; status?: string
  retentionLock?: string; retentionLockEnabled?: boolean
  snapshots?: { total: number; notExpired: number; expired: number }
  comp24h?: CompWindow; comp7d?: CompWindow
}
export interface Alert { id: string; postTime: string; severity: string; class: string; object: string; message: string; code?: string }
export interface DiskStates { inUse?: number; spare?: number; failed?: number; total?: number }
export interface Disk {
  id: string; slot?: string; model?: string; firmware?: string; serial?: string; capacity?: string; type?: string
  reallocatedSectors?: number; temperatureC?: number; latencyMs?: number; busyPct?: number
}
export interface Enclosure { id: string; model: string; serial: string; state: string; capacity: string }
export interface Port {
  name: string; speed?: string; supportedSpeeds?: string; linkUp?: boolean; state?: string
  mtu?: number; rxErrors?: number; rxDropped?: number; txErrors?: number; txDropped?: number
}
export interface Route { gateway: string; source: string; interfaceAddress: string }
export interface ReplicationContext { ctx: number; mode?: string; destination?: string; connectionHost?: string; enabled?: boolean; encryption?: boolean; state?: string; error?: string; connection?: string }
export interface PerfSample { time: string; readMBs: number; writeMBs: number; replNetInMBs: number; replNetOutMBs: number; replPreInMBs: number; replPreOutMBs: number; opsPerSec: number }
export interface Certificate { kind: string; subject: string; validUntil?: string }
export interface Security {
  encryptionEnabled?: boolean; tlsVersion?: string; mfaEnforced?: boolean; ssoEnabled?: boolean
  servicesEnabled: string[]; ddboostFileReplEncryption?: boolean
}
export interface Ntp { enabled?: boolean; lastSyncServer?: string }
export interface Stability { reboots?: number; crashesLifetime?: number; crashesSinceBoot?: number; kernelErrorLines: string[]; pciErrorLines: string[]; recoveredReadErrors: { device: string; total: number }[] }
export interface Nvram { errorsLine?: string; batteryStatuses: string[] }
export interface Facts {
  capacity?: CapacityNow; compression?: Compression; availability?: Availability
  consumptionDaily: ConsumptionPoint[]; consumptionWeekly: ConsumptionPoint[]; licenses?: Licenses
  mtrees: Mtree[]; alerts: Alert[]; alertsHistory: Alert[]
  diskStates?: DiskStates; disks: Disk[]; enclosures: Enclosure[]; nvram?: Nvram
  ports: Port[]; routes: Route[]; replication: ReplicationContext[]; perf: PerfSample[]
  certificates: Certificate[]; security: Security; ntp?: Ntp; stability: Stability
}
export interface CapacityPoint { date: string; availableGiB: number }
export interface Projection { sizeGiB: number; points: number; fromDate: string; toDate: string; slopeGiBPerDay: number; date80?: string; date90?: string; dateFull?: string }
export type FindingLevel = 'orange' | 'red'
export type FindingCategory = 'security' | 'configuration' | 'operations'
export interface Finding { ruleId: string; category: FindingCategory; focus: string; level: FindingLevel; subject: string; value: string; source: string }
export interface SystemAnalysis { facts: Facts; capacitySeries: CapacityPoint[]; projection?: Projection; compressionTrend: { date: string; totalFactor: number }[]; findings: Finding[] }
```

**Interfaces — Produces** (`src/engines/facts/lookup.ts`):
- `findSection(snap: AsupSnapshot, name: string): Section | undefined`
- `findSubsection(snap: AsupSnapshot, title: string): Subsection | undefined` — first subsection with that exact title across all sections.
- `num(s: string | undefined): number | undefined` — trims; removes `,`, `%`, trailing `x`; `''`, `'-'`, `'n/a'`, non-numeric → `undefined`.
- `parseKeyValues(lines: string[]): Record<string, string>` — for each line: `^\s*([^:]+?):\s+(.*\S)\s*$` (key with colon) else `^\s*(\S.*?\S)\s{2,}(\S.*?)\s*$` (key, 2+ spaces, value). Keys trimmed. First occurrence wins.
- `parseRegistry(snap: AsupSnapshot): Record<string, string>` — lines `key = value` of section `REGISTRY`.
- `firstTable(sub: Subsection | undefined): Table | undefined`.

- [ ] **Step 1: Failing tests** `lookup.test.ts` (rich fixture):
  - `findSubsection(snap,'Licenses')` defined; `findSubsection(snap,'Nope')` undefined.
  - `num('1,234.5')`=1234.5; `num('58%')`=58; `num('105.3x')`=105.3; `num('-')`, `num('n/a')`, `num('')` undefined; `num('-651')`=-651.
  - `parseKeyValues(['Valid Until:         Fri Sep 03 13:50:31 2027','System availability                                     99.966%'])` → `{ 'Valid Until': 'Fri Sep 03 13:50:31 2027', 'System availability': '99.966%' }`.
  - `parseRegistry(snap)['config_master.services.scp']` = `'true'`; `['security.mfa.enforce_flag']` = `'false'`.
- [ ] **Step 2: Run** `npx vitest run src/engines/facts/lookup.test.ts` → FAIL.
- [ ] **Step 3: Implement** types + helpers; remove `@types/*` alias entries.
- [ ] **Step 4: Run** `npm run typecheck && rtk proxy npm run lint && npm run test:run` → green.
- [ ] **Step 5: Commit** `feat(facts): fact types, lookup helpers, rich anonymised fixture` (includes the fixture).

---

### Task 2: Value & capacity facts

**Files:** `src/engines/facts/capacity.ts`, `capacity.test.ts`
**Consumes:** Task 1 helpers/types. **Produces:**
- `extractCapacity(snap): CapacityNow | undefined` — `SERVER USAGE` table row starting `/data: post-comp` (size, used, avail, use%, cleanable); `preCompGiB` from the `/data: pre-comp` row's Used.
- `extractCompression(snap): Compression | undefined` — subsection `Filesys Compression`: row `Currently Used:*` (pre, post, total from `92.1x (98.9)` → total 92.1, reductionPct 98.9); rows starting `Last 7 days` / `Last 24 hrs` → `CompWindow` (all five fields) or `undefined` when the row has no numbers.
- `extractAvailability(snap): Availability | undefined` — `System Availability Metric` via `parseKeyValues`.
- `extractConsumption(snap, which: 'daily' | 'weekly'): ConsumptionPoint[]` — find line `--- daily consumption ---` / `--- weekly consumption ---` in any section; rows after the dashed separator until blank; split on whitespace: `date(YYYY/MM/DD→YYYY-MM-DD) time available consumed data repl ovhd cleaned`.
- `extractLicenses(snap): Licenses | undefined` — `Licenses`: table rows → entries (`feature`, `capacity` e.g. `'1222.36 TiB'`, `type`, `state`, `expiration`); `activeTierTiB` from `Licensed Active Tier capacity: 1222.36 TiB*`.

- [ ] **Step 1: Failing tests** (rich fixture):
  - capacity: `{ sizeGiB: 1214477.6, usedGiB: 698443.8, availGiB: 516033.9, usedPct: 58, cleanableGiB: 15270.3, preCompGiB: 73565256 }`.
  - compression: `preCompGiB 73565255.9`, `postCompGiB 698443.8`, `totalFactor 105.3`, `reductionPct 99.1`; `last24h` = `{ preCompGiB: 1016839.1, postCompGiB: 6823.6, globalFactor: 72.5, localFactor: 2.1, totalFactor: 149 }`; `last7d` undefined.
  - availability: `since 'Aug 06 13:14:04 CEST 2024'`, `systemPct 99.966`, `systemExclControlledPct 100`, `fsPct 99.955`, `fsExclControlledPct 99.994`.
  - weekly: length 13; `[0]` = `{ date: '2026-09-11', availableGiB: 538915, consumedGiB: 22377, dataGiB: 9537, replGiB: 87939, ovhdGiB: 3888, cleanedGiB: 78987 }`; last date `'2026-12-04'`, `ovhdGiB -96159`.
  - daily: length 13; the `'2026-12-02'` point has `consumedGiB -90244`, `ovhdGiB 15120039`, `cleanedGiB 15219421`.
  - licenses: `activeTierTiB 1222.36`; 2 entries; `entries[0].feature 'CAPACITY-ACTIVE'`, `capacity '1222.36 TiB'`.
  - minimal fixture (`asup-minimal.txt`): compression/availability/licenses undefined, consumption `[]`, capacity defined (usedPct 65).
- [ ] **Step 2–4:** RED (`npx vitest run src/engines/facts/capacity.test.ts`), implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(facts): capacity, compression, availability, consumption, licenses`.

---

### Task 3: MTree facts

**Files:** `src/engines/facts/mtrees.ts`, `mtrees.test.ts`
**Produces:** `extractMtrees(snap): Mtree[]` — base list from `Mtree List` (path, preCompGiB, status); join by path:
- `Mtree Show Compression`: rows split on whitespace → `path, pre24, post24, g24, l24, total24(red), pre7, post7, g7, l7, total7(red)`; `total` cell `1.6(38.2)` → totalFactor 1.6; `-` → field undefined; a window whose five values are all undefined → window undefined.
- `Mtree Retention-lock Status`: blocks `Mtree: <path>` followed by an Option/Value table; `retentionLock` = value of `Retention-lock`; `retentionLockEnabled` = value starts with `enabled`.
- `Snapshot List Summary`: rows (path right-aligned) split on whitespace → `snapshots { total, notExpired, expired }`.
Paths appearing only in a joined table are appended (sorted by first appearance).

- [ ] **Step 1: Failing tests** (rich fixture):
  - 6 MTrees; `[0]` path `/data/col1/backup`, `preCompGiB 0`, `status 'RW'`, `retentionLock 'disabled (never enabled)'`, `retentionLockEnabled false`, `snapshots { total: 0, notExpired: 0, expired: 0 }`, `comp24h` undefined.
  - `/data/col1/oracle-dev-val-x0000-b`: `preCompGiB 78874.3`, `status 'RO/RD'`, `comp24h.totalFactor 1.6`, `comp7d { preCompGiB: 178110.8, postCompGiB: 2797.1, globalFactor: 55.3, localFactor: 1.2, totalFactor: 63.7 }`, `snapshots { total: 4, notExpired: 1, expired: 3 }`, `retentionLockEnabled` undefined (no block for it in the fixture).
  - minimal fixture → `[]`.
- [ ] **Step 2–4:** RED, implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(facts): MTrees with compression, retention lock, snapshots`.

---

### Task 4: Alerts, stability, disk states, NVRAM

**Files:** `src/engines/facts/health.ts`, `health.test.ts`
**Produces:**
- `extractAlerts(snap, which: 'current' | 'history'): Alert[]` — `Current Alerts` / `Alerts History` first table; rows with an empty `Id` skipped; `code` = `/EVT-[A-Z]+-\d+/` match in message. History table columns include `Clear Time` — map by column name, not index.
- `extractStability(snap): Stability` — `CRASH INFORMATION` lines `Number of reboots: N`, `Number of DDFS crashes over lifetime: N`, `... since last boot: N`; `kernelErrorLines` = non-blank lines of section `KERNEL ERRORS` excluding `GENERATED:`; `pciErrorLines` = same for `PCI and MEMORY ERRORS` also excluding `Show the latest 20 occurrences of each kind of error`; `recoveredReadErrors` from `Disk Read Error History` lines ` /dev/<dev> Recovered Er: total=<n> …` (lines `no error` ignored).
- `extractDiskStates(snap): DiskStates | undefined` — `Disk Status` table, column `Active tier`, rows `In Use`, `Spare`, `Failed` (if present), `TOTAL DISKS`.
- `extractNvram(snap): Nvram | undefined` — `NVRAM Status`: `errorsLine` = text after `Errors` on the card row; `batteryStatuses` = `Status` column of the batteries table.

- [ ] **Step 1: Failing tests:**
  - rich current alerts: 1 alert `{ id: 'p0-15835', postTime: 'Thu Nov 26 12:37:50 2026', severity: 'WARNING', class: 'SystemMaintenance', object: '', code: 'EVT-SPACE-00009' }`, message starts `'EVT-SPACE-00009: Core dump capability'`.
  - rich history → `[]` (header-only table).
  - minimal current alerts: 1 alert, `code 'EVT-REPL-00006'`, `object 'context=13'`.
  - stability rich: `reboots 33, crashesLifetime 16, crashesSinceBoot 8, kernelErrorLines [], pciErrorLines [], recoveredReadErrors []`.
  - `recoveredReadErrors` from synthetic lines `[' /dev/dm-5 Recovered Er: total=11 [0 0]', ' /dev/dm-1 no error']` placed in a `Disk Read Error History` subsection built by string concat onto the minimal fixture → `[{ device: 'dm-5', total: 11 }]`.
  - diskStates rich: `{ inUse: 224, spare: 16, total: 240 }` (`failed` undefined).
  - nvram rich: `errorsLine '0 memory (0 uncorrectable), 0 PCI, 0 controller'`, `batteryStatuses ['ok']`.
- [ ] **Step 2–4:** RED, implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(facts): alerts, stability, disk states, NVRAM`.

---

### Task 5: Hardware & network facts

**Files:** `src/engines/facts/hardware.ts`, `hardware.test.ts`
**Produces:**
- `extractEnclosures(snap): Enclosure[]` — `Enclosure Show Summary` table.
- `extractDisks(snap): Disk[]` — base `Disk Show Hardware` (model whitespace-normalised to single spaces); join by id: `Disk Show Reliability-Data` (`reallocatedSectors`, `temperatureC` from `28 C   82 F`); `Disk Show Performance` rows split on whitespace: 14 tokens `id rKiB rIOPs rResp rOps wKiB wIOPs wResp wOps rwMiB rwIOPs rwResp random% busy%` → `latencyMs` = rwResp, `busyPct` = busy%.
- `extractPorts(snap): Port[]` — base `Net Show Hardware` (`speed`, `supportedSpeeds` = `Supp Speeds`, `linkUp` = `Link Status === 'yes'`, `state`); join by interface name from `Net Show Config` blocks (`<name>  Link encap:` … `MTU:<n>`, `RX packets:… errors:<n> dropped:<n>`, `TX packets:… errors:<n> dropped:<n>`). Interfaces only in `Net Show Config` are not added.
- `extractRoutes(snap): Route[]` — `Net Route Show Gateway Detailed` table (`gateway IP`, `source`, `interface address`).

- [ ] **Step 1: Failing tests** (rich):
  - 6 enclosures; `[4]` = `{ id: '5', model: 'FS25', serial: 'ENCSN00', state: 'Online', capacity: '25 Slots' }`.
  - 7 disks; `'1.1'`: `model 'KIOXIA KPM7XRUG1T92'`, `type 'SAS-SSD'`, `reallocatedSectors 0`, `temperatureC 28`, `latencyMs 0.12`, `busyPct 1.28`; `'2.1'`: `reallocatedSectors 432`, `temperatureC 29`, `latencyMs` undefined (not in perf excerpt).
  - 8 ports; `ethMa`: `speed '10Gb/s'`, `linkUp true`, `state 'running'`, `mtu 9000`, `rxErrors 0`, `rxDropped 262081`, `txDropped 0`; `ethMb.rxDropped 170222`; `eth3a.mtu` undefined.
  - 4 routes; `[0]` = `{ gateway: '198.11.1.1', source: 'eth3a', interfaceAddress: '-' }`.
- [ ] **Step 2–4:** RED, implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(facts): enclosures, disks, ports, routes`.

---

### Task 6: Security, NTP, certificates, replication

**Files:** `src/engines/facts/security.ts`, `security.test.ts`
**Produces:**
- `extractCertificates(snap): Certificate[]` — `Adminaccess Certificate Show Detailed Host` (and `… Detailed CA` if present) via `parseKeyValues`: `kind` = `Type`, `subject` = `Subject/Issued To`, `validUntil` = `Valid Until` converted from `Fri Sep 03 13:50:31 2027` to local ISO `'2027-09-03T13:50:31'` (pure string conversion, no `Date` timezone math).
- `extractSecurity(snap): Security` — `encryptionEnabled` from `Filesystem Encryption Status` line `Encryption enabled:  no|yes`; `tlsVersion` from `Adminaccess Option Show` row `tls-version`; registry: `mfaEnforced` = `security.mfa.enforce_flag === 'true'`, `ssoEnabled` = `config_master.oidc_sso.enabled === 'true'`, `servicesEnabled` = sorted names `x` of `config_master.services.<x> = true` where `<x>` has no dot; `ddboostFileReplEncryption` from `DDBOOST File-Replication Option Show` row `Encryption` (`enabled` → true).
- `extractNtp(snap): Ntp | undefined` — `Ntp Status` via `parseKeyValues`: `enabled` = `Status === 'Enabled'`, `lastSyncServer`.
- `extractReplication(snap): ReplicationContext[]` — `Replication Status`: consecutive key/value blocks, each starting at `CTX:`; `enabled` = `yes`; `encryption` = `Replication encryption` is `enabled`.

- [ ] **Step 1: Failing tests** (rich):
  - certificates: 1 `{ kind: 'host', subject: 'ddtest-0001-b.________.____', validUntil: '2027-09-03T13:50:31' }`.
  - security: `{ encryptionEnabled: false, tlsVersion: 'TLSv1.2', mfaEnforced: false, ssoEnabled: false, servicesEnabled: ['https', 'scp', 'ssh'], ddboostFileReplEncryption: false }`.
  - ntp: `{ enabled: true, lastSyncServer: '198.111.111.1' }`.
  - replication: 1 context `{ ctx: 1, mode: 'destination', enabled: true, encryption: false, state: 'normal', error: 'no error', connection: 'idle since Fri Dec 11 06:35:10' }` (plus destination/connectionHost strings).
  - minimal fixture: `extractSecurity` → `{ servicesEnabled: [] }` only; others `[]`/undefined.
- [ ] **Step 2–4:** RED, implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(facts): certificates, security posture, NTP, replication`.

---

### Task 7: Capacity analytics

**Files:** `src/engines/analytics/capacity.ts`, `capacity.test.ts`
**Consumes:** `ConsumptionPoint`, `CapacityPoint`, `Projection` (Task 1).
**Produces:**
- `buildCapacitySeries(inputs: { weekly: ConsumptionPoint[]; daily: ConsumptionPoint[]; usage?: { date: string; availGiB: number } }[]): CapacityPoint[]` — inputs ordered oldest → newest ASUP; merge all points by `date` (later input wins), sort ascending.
- `projectCapacity(series: CapacityPoint[], sizeGiB: number): Projection | undefined` — `undefined` if `< 3` points. Least-squares fit of **used = sizeGiB − availableGiB** against day offset from the first date (UTC date arithmetic on `YYYY-MM-DD`). `slopeGiBPerDay` rounded to 1 decimal; `date80/date90/dateFull` = first day (from the last point's date, using the fitted line) where fitted used ≥ 80 % / 90 % / 100 % of size, as `YYYY-MM-DD`; all undefined when slope ≤ 0; a threshold already exceeded at the last point → that last date.
- `compressionTrend(inputs: { date: string; totalFactor?: number }[]): { date: string; totalFactor: number }[]` — drop undefined, sort by date.

- [ ] **Step 1: Failing tests:**
  - merge: input A daily `[2026-01-01 avail 500, 2026-01-02 avail 490]`, input B daily `[2026-01-02 avail 491, 2026-01-03 avail 480]` → `[{01:500},{02:491},{03:480}]`.
  - projection: size 1000, avail 500/490/480 on `2026-01-01/02/03` → `slopeGiBPerDay 10`, `points 3`, `fromDate '2026-01-01'`, `toDate '2026-01-03'`, `date80 '2026-01-31'`, `date90 '2026-02-10'`, `dateFull '2026-02-20'`.
  - 2 points → undefined; flat/declining usage → dates undefined, slope ≤ 0.
  - cleaning dip: series built from the rich fixture's daily consumption (size 1214477.6) → projection defined, `points 13`, no `NaN` in any field.
  - trend: `[{date:'2026-02-01',totalFactor:90},{date:'2026-01-01'},{date:'2026-01-15',totalFactor:80}]` → `[{'2026-01-15',80},{'2026-02-01',90}]`.
- [ ] **Step 2–4:** RED, implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(analytics): capacity series, projection, compression trend`.

---

### Task 8: Performance facts

**Files:** `src/engines/facts/perf.ts`, `perf.test.ts`
**Produces:** `extractPerf(snap): PerfSample[]` — section `SYSTEM SHOW PERFORMANCE LEGACY VIEW`, data lines matched by:

```ts
/^(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d:\d\d)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\/\s*([\d.]+)\s+([\d.]+)\/\s*([\d.]+)\s+(\d+)/
```

→ `time 'YYYY-MM-DDTHH:MM:SS'`, read, write, replNet in/out, replPre in/out, ops.

- [ ] **Step 1: Failing tests** (rich): 9 samples; `[0]` = `{ time: '2026-12-10T06:45:00', readMBs: 0, writeMBs: 0, replNetInMBs: 0.44, replNetOutMBs: 0.01, replPreInMBs: 2.76, replPreOutMBs: 0, opsPerSec: 11 }`; the `07:15:00` sample has `replPreInMBs 20447.05`, `opsPerSec 139`; minimal fixture → `[]`.
- [ ] **Step 2–4:** RED, implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(facts): performance samples (legacy view)`.

---

### Task 9: Findings catalogue

**Files:** `src/engines/findings/rules.ts`, `src/engines/findings/evaluate.ts`, `evaluate.test.ts`
**Consumes:** `Facts`, `Projection`, `Finding` (Task 1) only — build `Facts` objects literally in tests (do not depend on Tasks 2–8).
**Produces:**
- `rules.ts`: exported `THRESHOLDS` const (every number below, one place) and `RULES: { id; category; focus; source }[]` (metadata for the deck legend in P3).
- `evaluateFindings(facts: Facts, projection: Projection | undefined, now: Date): Finding[]` — order = rule table order; `subject` = the object concerned (`'system'`, port name, disk id, MTree path, alert id…); `value` = the observed value as text.

| ruleId | category / focus | orange | red | source |
|---|---|---|---|---|
| `capacity.used` | operations / capacity | usedPct ≥ 80 | ≥ 90 | SERVER USAGE |
| `capacity.projection` | operations / capacity | dateFull < now + 365 d | < now + 182 d | consumption tables |
| `capacity.license` | operations / capacity | sizeGiB > activeTierTiB × 1024 | — | Licenses |
| `reduction.mtree` | operations / data reduction | comp7d.totalFactor < 2 with preCompGiB > 0 | — | Mtree Show Compression |
| `replication.state` | operations / replication | state ≠ `normal` | error ≠ `no error` | Replication Status |
| `alerts.active` | operations / alerts | severity WARNING | CRITICAL, ALERT or EMERGENCY | Current Alerts |
| `disk.reallocated` | operations / hardware | reallocatedSectors > 0 | — | Disk Show Reliability-Data |
| `disk.failed` | operations / hardware | — | diskStates.failed > 0 | Disk Status |
| `disk.temperature` | operations / hardware | ≥ 45 °C | ≥ 55 °C | Disk Show Reliability-Data |
| `stability.crash` | operations / stability | crashesSinceBoot > 0 | — | CRASH INFORMATION |
| `stability.kernel` | operations / stability | kernel or PCI error lines > 0 | — | KERNEL / PCI ERRORS |
| `stability.readErrors` | operations / hardware | recovered read errors > 0 (per device) | — | Disk Read Error History |
| `hardware.nvram` | operations / hardware | battery ≠ `ok` or errorsLine not starting `0 memory (0 uncorrectable), 0 PCI, 0 controller` | — | NVRAM Status |
| `network.drops` | operations / networking | rx+tx dropped > 1000 or rx+tx errors > 0 (per port) | — | Net Show Config |
| `network.linkDown` | configuration / networking | `linkUp === false` | — | Net Show Hardware |
| `network.mtu` | configuration / networking | mtu ∉ {1500, 9000} | — | Net Show Config |
| `time.ntp` | configuration / time | ntp.enabled === false | — | Ntp Status |
| `security.retentionLock` | security / resilience | some MTrees with retention info not enabled | none enabled | Mtree Retention-lock Status |
| `security.encryption` | security / encryption | encryptionEnabled === false | — | Filesystem Encryption Status |
| `security.ddboostReplEncryption` | security / encryption | ddboostFileReplEncryption === false | — | DDBOOST File-Replication Option Show |
| `security.mfa` | security / authentication | mfaEnforced === false | — | REGISTRY |
| `security.insecureServices` | security / attack surface | any of `scp`, `telnet`, `ftp`, `http` enabled (value = list) | — | REGISTRY |
| `security.tls` | security / crypto | — | tlsVersion < `TLSv1.2` | Adminaccess Option Show |
| `security.certificate` | security / certificates | validUntil < now + 90 d | < now + 30 d or expired | Adminaccess Certificate Show |

Not covered (no ASUP source found — record in ADR in Task 10): default route on slower port, DDBoost client encryption, FIPS, syslog forwarding, secure boot, SSO beyond OIDC flag.

- [ ] **Step 1: Failing tests:**
  - `richLikeFacts` literal (usedPct 58; 1 WARNING alert `p0-15835`; disk `2.1` reallocated 432 temp 29; crashesSinceBoot 8; ports ethMa dropped 262081 mtu 9000 / ethMb dropped 170222; mtrees with retention info both disabled; encryption false; ddboost repl encryption false; mfa false; services `['https','scp','ssh']`; tls `TLSv1.2`; cert validUntil `2027-09-03T13:50:31`; nvram ok; ntp enabled) with `now = new Date('2026-12-11T12:00:00')`, no projection → ruleIds exactly, in order: `alerts.active`(orange), `disk.reallocated`(orange, subject `'2.1'`, value `'432'`), `stability.crash`(orange, value `'8'`), `network.drops`(orange, `ethMa`), `network.drops`(orange, `ethMb`), `security.retentionLock`(red), `security.encryption`, `security.ddboostReplEncryption`, `security.mfa`, `security.insecureServices`(value `'scp'`).
  - boundaries: usedPct 79.9 → none, 80 → orange, 90 → red; temperature 45 → orange, 55 → red; certificate `validUntil` now+29 d → red, now+89 d → orange, now+91 d → none; projection dateFull now+100 d → red, now+300 d → orange, undefined → none.
  - empty facts (all arrays empty, optional fields undefined, `security: { servicesEnabled: [] }`) → `[]`.
- [ ] **Step 2–4:** RED (`npx vitest run src/engines/findings/evaluate.test.ts`), implement, GREEN + typecheck + lint.
- [ ] **Step 5: Commit** `feat(findings): rule catalogue and evaluator`.

---

### Task 10: `extractFacts`, `analyzeSystem`, CLI `--findings`, ADR, release gate

**Files:**
- Create: `src/engines/facts/index.ts` (`extractFacts`), `src/engines/analyze.ts`, `src/engines/analyze.test.ts`, `docs/adr/0003-findings-catalogue.md`
- Modify: `src/cli/dump.ts`, `src/cli/dump.test.ts`, `CLAUDE.md` (architecture line: facts → analytics → findings)

**Consumes:** every `extract*` (Tasks 2–6, 8), analytics (Task 7), `evaluateFindings` (Task 9).
**Produces:**
- `extractFacts(snap: AsupSnapshot): Facts` — calls every extractor (`alerts` = current, `alertsHistory` = history).
- `analyzeSystem(history: SystemHistory, now: Date): SystemAnalysis` — `facts` = `extractFacts(history.latest)`; `capacitySeries` = `buildCapacitySeries` over all snapshots oldest→newest (`usage` point = snapshot date from `generatedEpoch` as UTC `YYYY-MM-DD` with `capacity.availGiB`); `projection` = `projectCapacity(series, facts.capacity.sizeGiB)` when capacity known; `compressionTrend` from each snapshot (`date` as above, `compression.totalFactor`); `findings` = `evaluateFindings(facts, projection, now)`.
- CLI: `--findings` prints, under each system line, one line per finding: `  [orange] operations/alerts alerts.active p0-15835 WARNING` (format: `  [<level>] <category>/<focus> <ruleId> <subject> <value>`), then `  projection: full <dateFull|n/a> (<points> points, <slope> GiB/day)` when a projection exists. `--json` output gains `analyses` (array aligned with `systems`).

- [ ] **Step 1: Failing tests:**
  - `analyzeSystem` on the rich fixture (now `2026-12-11T12:00:00`): `facts.mtrees.length 6`, `facts.perf.length 9`, `capacitySeries` length ≥ 13, `projection.points` ≥ 13, findings include `security.retentionLock` red and `alerts.active` orange.
  - `analyzeSystem` on the minimal fixture → no throw; findings contain `alerts.active` (WARNING `m0-450`); `projection` undefined.
  - two snapshots of the rich fixture (second with `GENERATED_EPOCH_TIME` +86400) → `compressionTrend` length 2.
  - CLI `--findings` on the rich fixture prints a line starting `  [red] security/resilience security.retentionLock`.
- [ ] **Step 2–4:** RED, implement, GREEN; `npm run test:coverage` (engines ≥ 75 %), typecheck, lint.
- [ ] **Step 5: ADR 0003** (Nygard): findings catalogue — facts vs judgement split, thresholds in `rules.ts`, no scores, not-covered list above, VtV as reference only.
- [ ] **Step 6: Real-sample check (local only, nothing committed):** `npm run dump -- --findings private/samples/*` → exit 0, ≥ 1 system, each with a `projection:` line and ≥ 1 finding, no exception. Report counts only.
- [ ] **Step 7: Release gate:** `rtk proxy npm outdated` → empty (else bump all, re-run checks); `npm audit` → 0 vulnerabilities.
- [ ] **Step 8: Commit** `feat: analyzeSystem, findings in asup-dump, ADR 0003`.
