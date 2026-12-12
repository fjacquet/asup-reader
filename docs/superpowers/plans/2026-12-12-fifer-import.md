# Fifer Import Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Load a fifer "Trending" `.xlsx` and produce the same customer PPTX deck, web dashboard and Excel workbook from it alone.

**Architecture:** A pure parser reads the workbook into raw sheets and an identity. Pure extractors fill the existing `Facts`. `analyzeFifer` returns a `SystemDeckData` whose `history` is a synthesized empty-sections snapshot, so every `history.latest.identity` consumer is unchanged, and whose new optional `fifer` field carries fifer's own analysis. Two new shared views (`fifer`, `cve`) and a "not provided" post-pass reuse the existing deck/web renderers.

**Tech Stack:** TypeScript strict, SheetJS `xlsx` (already a dependency; no new dependency), `fflate`, Zod, Vitest.

**Spec:** `docs/superpowers/specs/2026-12-12-fifer-import-design.md`. One deliberate deviation: no `source` field — presence of `SystemDeckData.fifer` is the discriminator (KISS).

**Waves:** [T1] → [T2, T3, T4] → [T5] → [T6, T7] → [T8] → [T9].

## Global Constraints

- Strict TS + `noUncheckedIndexedAccess`, `import type`, no enums/namespaces. Biome: single quotes, no semicolons, 2 spaces, 100 cols. Tests next to source as `*.test.ts`. Path aliases `@/*`, `@engines/*`, `@utils/*` (use `@/types/...`).
- Engines are pure. Zod at the parse boundary. KISS, DRY, functional.
- No new dependency. 100% client-side: no network call carries file content.
- Unknown is never stated as fact or shown green; missing/`N/A`/empty cells become `undefined`, never `0`/`NaN`.
- fr/en i18n key parity (tested by `src/i18n/index.test.ts`); every new UI string has both.
- `private/` is never read, copied or staged. Fixtures are synthetic, built in tests. The schema source is the appendix of the spec.
- Verify with `npm run typecheck`, `./node_modules/.bin/biome check .` (not `npm run lint`), `npx vitest run`.
- Stage explicit paths only (never `git add .`/`-A`). Commit with `git commit -F <file>`; message ends with the trailers `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_0148C11Xh11ijjNoMLbuCWUS`. Branch `feat/fifer-import`. No push, no merge.

## Review Focus

1. Empty `Concerns` / `PPDD CVEs` sheets (header only): views show 0 rows and neutral tone, never a green "OK" — pinned in T7.
2. Fractions vs percents: `Used Percent`/availability are fractions in the export (0.99966 means 99.966 %); capacity percent is computed from the GiB shown — pinned in T2.
3. Cells `N/A`, `n/a`, `''`, `None`: become `undefined` (`None` snapshots → 0); MTU `0` on non-running ports must not raise a network.mtu finding — pinned in T2 and T4.
4. Same serial in two fifer files keeps the latest report; an xlsx lacking `System Detail`+`Concerns` (our own workbook) stays `not-asup`; a corrupt xlsx is a `failedFiles` entry, never a throw — pinned in T6.
5. Missing optional sheets (no `Mtrees`, no `Certificates`…) give empty/undefined facts, not a crash — pinned in T3/T4.

---

### Task 1: Types, workbook reader, synthetic fixture

**Files:**
- Create: `src/types/fifer.ts`, `src/engines/parser/fifer.ts`, `src/engines/parser/fifer.test.ts`, `src/test/fifer.ts`

**Interfaces:**
- Produces (`src/types/fifer.ts`):
  - `type Sheets = Record<string, string[][]>` — sheet name → rows, header row first, every cell `String()`-ed.
  - `interface FiferExport { fileName: string; identity: AsupIdentity; sheets: Sheets }` (`AsupIdentity` from `@/types/asup`).
  - `type NotProvidedTopic = 'disks' | 'enclosures' | 'perf' | 'alerts' | 'stability' | 'nvram'`.
  - `interface Concern { category: string; focus: string; severity: string; deduction?: number; concern: string; details: string }`
  - `interface Cve { id: string; cvss?: number; severity: string; published: string; summary: string; url: string }`
  - `interface FiferScores { security?: number; operations?: number; configuration?: number; risk?: number }`
  - `interface FiferLifecycle { modelEndOfSupport?: string; ddosEndOfSupport?: string; contractStart?: string; contractEnd?: string }` (ISO `YYYY-MM-DD`)
  - `interface TrendPoint { date: string; usedTB: number; sizeTB: number; projectedTB?: number }`
  - `interface FiferExtras { customer?: string; scores: FiferScores; concerns: Concern[]; cves: Cve[]; lifecycle: FiferLifecycle; trend: TrendPoint[]; notProvided: NotProvidedTopic[] }`
- Produces (`src/engines/parser/fifer.ts`):
  - `looksLikeFifer(bytes: Uint8Array): boolean` — zip whose `xl/workbook.xml` names sheets `System Detail` and `Concerns` (read only that entry with fflate's `filter`).
  - `class FiferParseError extends Error { reason: 'no-identity' | 'unreadable' }`
  - `parseFifer(fileName: string, bytes: Uint8Array): FiferExport`
  - `fiferKv(exp: FiferExport, sheet: string): Record<string, string>` — `Metric`/`Value` sheets (empty record if the sheet is absent).
  - `fiferRows(exp: FiferExport, sheet: string): Record<string, string>[]` — header-keyed rows (empty if absent).
  - `excelDate(serial: number): string` — `YYYY-MM-DD`, epoch 1899-12-30, UTC math.
  - `tbToGiB(tb: number): number` — `tb * 1e12 / 2 ** 30` (the export's `(TB)` columns are decimal TB).
  - `num(s: string | undefined): number | undefined` — finite number, else `undefined` for `''`, `N/A`, `n/a`, `None`, non-numeric.
- Produces (`src/test/fifer.ts`): `FIFER_DEFAULT: Sheets` (values below), `fiferBytes(over?: Partial<Sheets>): Uint8Array` (builds a real xlsx with SheetJS; an `over` entry replaces the sheet, `null`-free: pass `{ Mtrees: [] }` to drop rows).

Fixture values (later tasks assert against these; header row first in each table):
- `System Detail` (Metric/Value): Hostname `dd-fifer-a`; Customer Name `Test Customer`; System Model Number `DD9900`; System Serial Number `FIF0000000001`; Service Tag `N/A`; Chassis Serial Number `N/A`; Security Score `0.2`; Operations Score `0.55`; Configuration Score `0.75`; Risk Factor `0.585`; System Version `8.3.1.20-1208918`; HA Enabled `false`; System Availability `0.99966`; System Availability Exluding Controlled Downtime `0.99977`; Filesystem Availability `0.99955`; Filesystem Availability Exluding Controlled Downtime `0.99966` (**the export misspells "Exluding"; keep it**); Time Zone `Europe/Zurich`; Report Generation Time `2026-12-11 06:36:38`; Model End of Support Date `2030-06-30`; DDOS End of Support Date `2027-06-30`; Contract Start `N/A`; Contract End `N/A`.
- `Active Tier Detail`: Post-Comp Size (TB) `1000`; Post-Comp Used (TB) `500`; Pre-Comp Used (TB) `50000`; Cleanable (TB) `10`; Reduction Ratio `100`; Used Percent `0.5`; Last 24 Hours Pre-Comp (TB) `1000`; Last 24 Hours Post-Comp (TB) `10`; Last 24 Hours Global Comp `50`; Last 24 Hours Local Comp `2`; Last 24 Hours Total Comp `100`; Last 7 Days Pre-Comp (TB) `7000`; Last 7 Days Post-Comp (TB) `70`; Last 7 Days Global Comp `50`; Last 7 Days Local Comp `2`; Last 7 Days Total Comp `100`.
- `Active Tier Dashboard` (headers: Date, Pre-Comp Used (TB), Post-Comp Used (TB), Post-Comp Size (TB), Reduction Ratio, Total File Count, Last 24 Hours Pre-Comp (TB), Last 24 Hours Post-Comp (TB), Last 7 Days Pre-Comp (TB), Last 7 Days Post-Comp (TB), Available Capacity (TB), Data (TB), Repl (TB), Ovhd (TB), Cleaned (TB)); three rows, Date serials `46349`, `46356`, `46363`; Post-Comp Used `490`/`495`/`500`; Size `1000`; Available `510`/`505`/`500`; Data `480`/`485`/`490`; Repl `5`; Ovhd `5`; Cleaned `1`; other columns `0`.
- `Active Tier Dashboard Data 1` (Date, Post-Comp Used (TB), Post-Comp Size (TB), 90% Utilization, 80% Utilization, Projected Post-Comp Used): rows `46349,490,1000,900,800,495` and `46356,495,1000,900,800,505`.
- `Concerns` (Category, Focus Area, Severity, Deduction, Concern, Details): `Security,Resilience,High,0.2,No retention lock,Enable it`; `Operations,Capacity,Medium,0.1,Capacity trend,Plan expansion`; `Configuration,Observability,Low,0.05,No syslog,Forward logs`.
- `PPDD CVEs` (CVE, CVSS, Severity, Published, Summary, URL): `CVE-2026-0001,9.800000000000001,CRITICAL,2026-10-28,Test critical,https://example.test/1`; `CVE-2026-0002,7.5,HIGH,2026-07-07,Test high,https://example.test/2`; `CVE-2026-0003,5.0,MEDIUM,2026-01-01,Test medium,https://example.test/3`.
- Other sheets as needed by T3/T4 (they extend this file): `Mtrees`, `Mtree Replication`, `IP Connections`, `Certificates`, `Capacity Licenses`, `Feature Licenses`, `Security Configuration`, `General Configuration`. T1 ships them with the values listed in T2–T4 "Fixture" lines; T1 implementer only needs the sheets above plus empty header-only versions of these.

- [ ] **Step 1: Write failing tests** in `src/engines/parser/fifer.test.ts`:
  - `excelDate`: `46023 → '2026-01-01'`, `46349 → '2026-11-23'`.
  - `tbToGiB(1) ≈ 931.32`.
  - `num`: `'1.5' → 1.5`, `'N/A' | 'n/a' | '' | 'None' | 'abc' → undefined`.
  - `looksLikeFifer(fiferBytes()) === true`; `false` for `strToU8('hello')`, for a zip with `xl/workbook.xml` naming only a `Systems` sheet, and for an ASUP text fixture.
  - `parseFifer('a.xlsx', fiferBytes())`: `identity` equals `{ serial: 'FIF0000000001', model: 'DD9900', ddosVersion: '8.3.1.20-1208918', hostname: 'dd-fifer-a', timeZone: 'Europe/Zurich', haEnabled: false, generatedOn: '2026-12-11 06:36:38', generatedEpoch: <local-time epoch of 2026-12-11T06:36:38 /1000, floored> }` (`chassisSerial`/`serviceTag` omitted because `N/A`); `fiferKv(exp,'System Detail').Hostname === 'dd-fifer-a'`; `fiferRows(exp,'Concerns')[0]?.Severity === 'High'`; `fiferRows(exp,'No Such Sheet')` is `[]`.
  - Errors: `parseFifer` of a workbook with `System Detail` lacking a serial → `FiferParseError` with `reason: 'no-identity'`; of `strToU8('x')` → `reason: 'unreadable'`.
- [ ] **Step 2: Run** `npx vitest run src/engines/parser/fifer.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement** `src/types/fifer.ts` (as above), `src/test/fifer.ts` (`XLSX.utils.aoa_to_sheet` per sheet, `XLSX.write({type:'array', bookType:'xlsx'})`; key/value sheets stored as `[['Metric','Value'], …]`), and `src/engines/parser/fifer.ts`: `XLSX.read(bytes,{type:'array'})`, `sheet_to_json(ws,{header:1, raw:true, defval:''})`, cells `String()`-ed. Zod schema validates serial/model/version/hostname non-empty and a parseable report time (`new Date(s.replace(' ', 'T'))`, local time like the rest of the repo). Optional identity fields omitted when `N/A`/empty.
- [ ] **Step 4: Run** the test → PASS; run typecheck + biome.
- [ ] **Step 5: Commit** `src/types/fifer.ts src/engines/parser/fifer.ts src/engines/parser/fifer.test.ts src/test/fifer.ts` — `feat(fifer): workbook reader, types and synthetic fixture`.

---

### Task 2: Capacity facts

**Files:**
- Create: `src/engines/facts/fifer/capacity.ts`, `src/engines/facts/fifer/capacity.test.ts`
- Modify: `src/test/fifer.ts` (add `Capacity Licenses`, `Feature Licenses`)

**Interfaces:**
- Consumes: `FiferExport`, `fiferKv`, `fiferRows`, `excelDate`, `num`, `tbToGiB` (T1); `CapacityNow`, `Compression`, `Availability`, `ConsumptionPoint`, `Licenses` from `@/types/facts`.
- Produces: `extractCapacity(e: FiferExport): CapacityNow | undefined`; `extractCompression(e): Compression | undefined`; `extractAvailability(e): Availability | undefined`; `extractConsumptionWeekly(e): ConsumptionPoint[]`; `extractLicenses(e): Licenses | undefined`.

Fixture additions — `Capacity Licenses` (Feature, Shelf Model, Usable Capacity (TiB), Usable Capacity (TB), Raw Capacity (TB), License Type, License State, Expiration Date, Note): `CAPACITY-ACTIVE,HIGH_DENSITY,1222.36,1344,1680,permanent,active,n/a,`; `Feature Licenses` (Feature, Count, License Type, License State, Expiration Date, Note): `REPLICATION,1,permanent,active,n/a,`.

- [ ] **Step 1: Failing tests** (`capacity.test.ts`, on `parseFifer(…, fiferBytes())`):
  - capacity: `sizeGiB` ≈ 931322.57, `usedGiB` ≈ 465661.29, `availGiB === sizeGiB - usedGiB`, `usedPct === 50` (computed from the GiB, not the export's `Used Percent`), `cleanableGiB ≈ tbToGiB(10)`, `preCompGiB ≈ tbToGiB(50000)`.
  - compression: `totalFactor === 100`; `last24h` `{ preCompGiB ≈ tbToGiB(1000), postCompGiB ≈ tbToGiB(10), globalFactor: 50, localFactor: 2, totalFactor: 100 }`; `last7d.preCompGiB ≈ tbToGiB(7000)`.
  - availability: `systemPct ≈ 99.966`, `systemExclControlledPct ≈ 99.977`, `fsPct ≈ 99.955`, `fsExclControlledPct ≈ 99.966` (fractions × 100), `since` undefined.
  - consumptionWeekly: 3 points; `[0]` is `{ date: '2026-11-23', availableGiB ≈ tbToGiB(510), consumedGiB ≈ tbToGiB(490), dataGiB ≈ tbToGiB(480), replGiB ≈ tbToGiB(5), ovhdGiB ≈ tbToGiB(5), cleanedGiB ≈ tbToGiB(1) }`; a row with a non-numeric required cell is skipped.
  - licenses: `activeTierTiB === 1222.36`; entries include `{ feature: 'CAPACITY-ACTIVE', capacity: '1222.36 TiB', type: 'permanent', state: 'active', expiration: 'n/a' }` and `{ feature: 'REPLICATION', capacity: '1', type: 'permanent', state: 'active', expiration: 'n/a' }`.
  - missing: workbook with `Active Tier Detail` replaced by `[]` → capacity/compression `undefined`; `Capacity Licenses: []` → `licenses` has `activeTierTiB: undefined` and no CAPACITY entry (or `undefined` if both license sheets are empty).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the five extractors; `availGiB` and `usedPct` derived from size/used (usedPct rounded to 1 decimal); any required number `undefined` → return `undefined`.
- [ ] **Step 4: Run** → PASS; typecheck + biome.
- [ ] **Step 5: Commit** `src/engines/facts/fifer/capacity.ts src/engines/facts/fifer/capacity.test.ts src/test/fifer.ts` — `feat(fifer): capacity facts`.

---

### Task 3: Mtree and replication facts

**Files:**
- Create: `src/engines/facts/fifer/mtrees.ts`, `src/engines/facts/fifer/mtrees.test.ts`
- Modify: `src/test/fifer.ts`

**Interfaces:**
- Consumes: T1 helpers; `tbToGiB`, `num` from `@engines/parser/fifer` (T1); `Mtree`, `ReplicationContext`, `CompWindow`.
- Produces: `extractMtrees(e: FiferExport): Mtree[]`; `extractReplication(e: FiferExport): ReplicationContext[]`.

Fixture additions — `Mtrees` headers (the real ones used): `MTree Name, Status, Pre-Comp (TB), Retention Lock Status, Total Snapshots, Not Expired Snapshots, Expired Snapshots, Active Pre-Comp 24 Hours (TB), Active Post-Comp 24 Hours (TB), Active Dedup Factor 24 Hours (X:1), Active Compression Factor 24 Hours (X:1), Active Total Reduction 24 Hours (X:1), Active Pre-Comp 7 Days (TB), Active Post-Comp 7 Days (TB), Active Dedup Factor 7 Days (X:1), Active Compression Factor 7 Days (X:1), Active Total Reduction 7 Days (X:1)`; rows: `backup,RW,10,disabled (never enabled),None,N/A,N/A,1,0.01,50,2,100,7,0.07,50,2,100` and `locked,RW,5,enabled (compliance),3,2,1,,,,,,,,,,`. `Mtree Replication` headers `Context, Mode, Source Host, Source Path, Destination Host, Destination Path, Enabled, Encryption, State, Error, Connection Status`; rows `1,destination,src-host,/data/col1/a,dst-host,/data/col1/b,yes,disabled,normal,,idle since Fri Dec 11 06:35:10` and `2,source,src-host,/data/col1/c,dst-host,/data/col1/d,no,enabled,disabled,some error,`.

- [ ] **Step 1: Failing tests**:
  - `backup`: `path 'backup'`, `preCompGiB ≈ tbToGiB(10)`, `status 'RW'`, `retentionLock 'disabled (never enabled)'`, `retentionLockEnabled === false`, `snapshots` equals `{ total: 0, notExpired: 0, expired: 0 }` (`None` → 0 for the total; `N/A` counts → 0 only when total is `None`, else the three must all be numeric or `snapshots` is `undefined`), `comp24h` `{ preCompGiB ≈ tbToGiB(1), postCompGiB ≈ tbToGiB(0.01), globalFactor: 50, localFactor: 2, totalFactor: 100 }`, `comp7d` likewise.
  - `locked`: `retentionLockEnabled === true`, `snapshots` `{ total: 3, notExpired: 2, expired: 1 }`, `comp24h` `undefined` (all blank).
  - A status `N/A` retention value → `retentionLock` and `retentionLockEnabled` `undefined`.
  - replication ctx 1: `{ ctx: 1, mode: 'destination', destination: '/data/col1/b', connectionHost: 'src-host', enabled: true, encryption: false, state: 'normal', error: undefined, connection: 'idle since Fri Dec 11 06:35:10' }`; ctx 2: `connectionHost: 'dst-host'` (mode `source`), `enabled: false`, `encryption: true`, `error: 'some error'`.
  - `Mtrees: []` / `'Mtree Replication': []` → `[]`.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** `connectionHost` is the remote side: mode `destination` → Source Host, `source` → Destination Host. Blank/`N/A` → `undefined`.
- [ ] **Step 4: Run** → PASS; typecheck + biome.
- [ ] **Step 5: Commit** the 3 files — `feat(fifer): mtree and replication facts`.

---

### Task 4: Network, certificate, security and NTP facts

**Files:**
- Create: `src/engines/facts/fifer/system.ts`, `src/engines/facts/fifer/system.test.ts`
- Modify: `src/test/fifer.ts`

**Interfaces:**
- Consumes: T1 helpers; `Port`, `Certificate`, `Security`, `Ntp`.
- Produces: `extractPorts(e): Port[]`; `extractCertificates(e): Certificate[]`; `extractSecurity(e): Security`; `extractNtp(e): Ntp | undefined`.

Fixture additions — `IP Connections` headers `Port, Speed, Supported Speeds, State, MTU, Link Status, Enabled, Receive Packets, Receive Errors, Receive Dropped, Transmit Packets, Transmit Errors, Transmit Dropped`; rows `eth5a,25Gb/s,25Gb/s,running,9000,yes,yes,1000,0,0,2000,0,0` and `bmc0a,n/a,n/a,n/a,0,n/a,n/a,,,,,,`. `Certificates` headers `Type, Certificate Type, Application, Issued To, Issued By, Valid From, Valid Until, Fingerprint`; row `host,-,https,dd-fifer-a,dd-fifer-a,2026-08-03 13:50:31,2027-09-03 13:50:31,AA:BB`. `Security Configuration` (Metric/Value): TLS Version `1.2`; OIDC SSO Enabled `false`; SAML SSO Enabled `false`; MFA RSA SecureID Enabled `false`; MFA TOTP Enabled `false`; DDBOOST File Replication Encryption Enabled `false`. `General Configuration`: NTP Enabled `true`; NTP Last Synchronized Server `ntp.example.test`; Active Tier Encryption Enabled `false`; SSH Enabled `true`; Telnet Enabled `false`; FTP Enabled `false`; FTPS Enabled `false`; HTTP Enabled `false`; HTTPS Enabled `true`; SCP Enabled `false`.

- [ ] **Step 1: Failing tests**:
  - ports: `eth5a` → `{ name: 'eth5a', speed: '25Gb/s', supportedSpeeds: '25Gb/s', linkUp: true, adminUp: true, state: 'running', mtu: 9000, rxPackets: 1000, txPackets: 2000, rxErrors: 0, rxDropped: 0, txErrors: 0, txDropped: 0 }`; `bmc0a` → `linkUp`, `adminUp`, `state`, `mtu` all `undefined` (MTU `0` is not applicable, `n/a` is unknown) and counters `undefined`.
  - certificates: `[{ kind: 'host', subject: 'dd-fifer-a', validUntil: '2027-09-03T13:50:31' }]`.
  - security: `tlsVersion '1.2'`, `encryptionEnabled false`, `mfaEnforced false` (both MFA flags false), `ssoEnabled false`, `ddboostFileReplEncryption false`, `servicesEnabled` equals `['https', 'ssh']` (lower-case service names whose `<X> Enabled` is `true`, sorted). Align the service names with what `THRESHOLDS` in `src/engines/findings/rules.ts` expects as risky services (read it; the ASUP registry uses lower-case names such as `ssh`, `telnet`, `ftp`).
  - security with the MFA/SSO rows absent → `mfaEnforced`/`ssoEnabled` `undefined`.
  - ntp: `{ enabled: true, lastSyncServer: 'ntp.example.test' }`; sheet empty → `undefined`.
  - Optional sheets missing (`'IP Connections': []`, `Certificates: []`) → `[]`.
  - Grep `facts.routes` consumers (`grep -rn "\.routes\b" src`): if none read it, the combined facts (T5) set `routes: []`; record the grep result in the report.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** Booleans: `true`/`yes` → true, `false`/`no` → false, anything else `undefined`.
- [ ] **Step 4: Run** → PASS; typecheck + biome.
- [ ] **Step 5: Commit** — `feat(fifer): network, certificate, security and ntp facts`.

---

### Task 5: Extras and `analyzeFifer`

**Files:**
- Create: `src/engines/facts/fifer/index.ts`, `src/engines/facts/fifer/extras.ts`, `src/engines/facts/fifer/extras.test.ts`, `src/engines/analyzeFifer.ts`, `src/engines/analyzeFifer.test.ts`
- Modify: `src/types/deck.ts` (add `fifer?: FiferExtras` to `SystemDeckData`), `src/engines/analyze.ts` (export the local-date helper as `localDay`, reuse it), `src/test/fifer.ts` (add `fiferSystem(now?: Date): SystemDeckData`)

**Interfaces:**
- Consumes: T1–T4 exports.
- Produces:
  - `extractFiferFacts(e: FiferExport): Facts` — assembles T2–T4; `routes: []`, `alerts: []`, `alertsHistory: []`, `disks: []`, `enclosures: []`, `perf: []`, `diskStates: undefined`, `nvram: undefined`, `consumptionDaily: []`, `stability: { kernelErrorLines: [], pciErrorLines: [], recoveredReadErrors: [] }`.
  - `extractExtras(e: FiferExport): FiferExtras` — `customer`, `scores` (raw numbers from System Detail), `concerns` (sheet order), `cves` (`cvss` rounded to 1 decimal), `lifecycle` (`N/A`/blank → undefined, else ISO date), `trend` (from `Active Tier Dashboard Data 1`: `date = excelDate`, `usedTB`, `sizeTB`, `projectedTB`), `notProvided: ['disks','enclosures','perf','alerts','stability','nvram']`.
  - `analyzeFifer(e: FiferExport, now: Date): SystemDeckData` — `history` synthesized (`{ serial, snapshots: [snap], latest: snap }`, `snap = { fileName, preamble: {}, identity, sections: [], warnings: [] }`); `analysis` from `extractFiferFacts` + `buildCapacitySeries`/`projectCapacity`/`compressionTrend`/`evaluateFindings` exactly as `analyzeSystem` does (single snapshot; `usage` point dated `localDay(identity.generatedEpoch)`); `fifer: extractExtras(e)`.
  - `localDay(epoch: number): string` exported from `src/engines/analyze.ts`.

- [ ] **Step 1: Failing tests**:
  - `extras.test.ts`: `scores` `{ security: 0.2, operations: 0.55, configuration: 0.75, risk: 0.585 }`; `customer 'Test Customer'`; 3 concerns, first `{ category: 'Security', focus: 'Resilience', severity: 'High', deduction: 0.2, concern: 'No retention lock', details: 'Enable it' }`; 3 cves, first `cvss 9.8`, `id 'CVE-2026-0001'`; `lifecycle` `{ modelEndOfSupport: '2030-06-30', ddosEndOfSupport: '2027-06-30', contractStart: undefined, contractEnd: undefined }`; `trend[0]` `{ date: '2026-11-23', usedTB: 490, sizeTB: 1000, projectedTB: 495 }`; `notProvided` has the six topics; `Concerns: []` → `concerns: []` (not an error).
  - `analyzeFifer.test.ts` (`fiferSystem()` from `src/test/fifer.ts`): `history.latest.identity.hostname === 'dd-fifer-a'`; `history.latest.sections` is `[]`; `fifer` defined; `analysis.facts.capacity?.usedPct === 50`; `capacitySeries.length >= 1`; with the fixture **no finding has ruleId starting `disk.`, `alerts.`, `stability.`, `hardware.`** (absent topics raise nothing); a fixture with a replication ctx in state `disabled` + error yields a `replication.state` finding (rules still run on provided facts).
  - `analyze.ts` ASUP tests stay green (rename is internal).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as specified; add `fiferSystem` to `src/test/fifer.ts` (`analyzeFifer(parseFifer('fifer.xlsx', fiferBytes()), now)`; default `now = new Date('2026-12-11T12:00:00')`).
- [ ] **Step 4: Run** `npx vitest run` (whole suite) → PASS; typecheck + biome.
- [ ] **Step 5: Commit** all touched paths — `feat(fifer): extras and analyzeFifer`.

---

### Task 6: Ingest wiring, store, DropZone, CLI

**Files:**
- Modify: `src/types/asup.ts` (`IngestResult` gains `fifer: FiferExport[]`), `src/engines/ingest.ts`, `src/engines/assemble.ts`, `src/store/asupStore.ts`, `src/hooks/useIngest.ts`, `src/components/DropZone.tsx`, `src/i18n/fr/ui.json`, `src/i18n/en/ui.json` (hint mentions `.xlsx`), plus tests: `src/engines/ingest.test.ts`, `src/engines/assemble.test.ts`, `src/store/asupStore.test.ts`, `src/components/DropZone.test.tsx`, `src/cli/deck.test.ts`
- Every other construction site of `IngestResult` (typecheck lists them) gets `fifer: []`.

**Interfaces:**
- Consumes: `looksLikeFifer`, `parseFifer`, `FiferParseError` (T1); `analyzeFifer` (T5).
- Produces: `ingestAsups(files)` now also returns `fifer`; `countSystems(r: IngestResult): number` exported from `src/engines/ingest.ts` (`systems.length + fifer.length`); `assembleDeckInput` returns ASUP systems then fifer systems (`analyzeFifer(e, now)`).

- [ ] **Step 1: Failing tests**:
  - ingest: `ingestAsups([{ name: 'x.xlsx', bytes: fiferBytes() }])` → `fifer.length 1`, `systems.length 0`, `failedFiles []`; the same file twice → 1; two files same serial, later report time wins (`generatedEpoch`); an xlsx made by `buildWorkbook`-style (sheet `Systems` only) and the existing `report.xlsx` `<x/>` case stay `{ reason: 'not-asup' }`; a truncated fifer zip (`fiferBytes().slice(0, 40)`) → `failedFiles[0]` `{ file, reason: 'unreadable' }`; a fifer workbook with `System Detail` missing the serial → `reason: 'no-identity'`; an ASUP and a fifer in one call → both returned.
  - assemble: deck `systems` has 2 entries (asup first, fifer second) and `systems[1]?.fifer` defined.
  - store: `addFiles([fiferInput])` → `deck?.systems.length === 1`; `countSystems` drives the deck condition.
  - DropZone: `.xlsx` file is accepted; `.pdf` still ignored; the input's `accept` attribute is `.txt,.gz,.zip,.xlsx`.
  - useIngest: the `noSystems` toast fires only when `countSystems(result) === 0`.
  - CLI: writing `fiferBytes()` to a temp dir and running `runCli([file, '--out', out.pptx, '--quiet'])` exits 0 and writes a non-empty file.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement.** In `ingest.ts` sniff before `decodeInput`: `looksLikeFifer(bytes)` → `parseFifer`; catch `FiferParseError` → `failedFiles` with its `reason` (and `detail` for `no-identity`), other errors → `unreadable`. Group fifer exports by serial, keep the greatest `identity.generatedEpoch`; output sorted by hostname.
- [ ] **Step 4: Run** `npx vitest run` → PASS; typecheck + biome.
- [ ] **Step 5: Commit** explicit paths — `feat(fifer): ingest, store, dropzone and cli`.

---

### Task 7: `fifer` and `cve` views

**Files:**
- Create: `src/engines/views/fifer.ts`, `src/engines/views/fifer.test.ts`, `src/i18n/fr/fifer.json`, `src/i18n/en/fifer.json`
- Modify: `src/engines/views/keys.ts`, `src/engines/views/build.ts`, `src/i18n/index.ts` (register the `fifer` domain), `src/engines/views/build.test.ts`

**Interfaces:**
- Consumes: `SystemDeckData.fifer` (T5), view helpers (`detailView`, `na`, `messageTitle` in `./helpers`), types in `./types`.
- Produces:
  - `fiferView: ViewBuilder`, `cveView: ViewBuilder` (kinds `'fifer'`, `'cve'`).
  - `keys.ts`: `FIFER_KEYS = ['fifer', 'cve'] as const`; `DetailKey` becomes `(typeof DETAIL_KEYS)[number] | (typeof FIFER_KEYS)[number]`; `detailKeys(sys: SystemDeckData): readonly DetailKey[]` = for a fifer system `['identity', 'fifer', 'cve', …rest of DETAIL_KEYS]`, else `DETAIL_KEYS`.
  - `buildViews` iterates `detailKeys(sys)` (`DETAIL_VIEWS` gains `fifer`, `cve`).

View content (all strings through `t`, keys under `fifer.*`, both languages):
- `fifer`: title `messageTitle(host, t('fifer.title.main', { count: concerns.length }))`; tiles `security`, `operations`, `configuration`, `risk` (value `fmt.num(score, 2)` or n/a; **tone `'primary'`, never green/orange/red**, the scale direction is undocumented), then `concerns high` (tone `red` if > 0 else `primary`) and `concerns medium` (tone `orange` if > 0 else `primary`); facts: model end of support, DDOS end of support, contract start/end, customer (`na` when undefined); chart: a `line` of `trend` (categories dates; series used `primary`, projected `accent` dashed, size `muted` dashed; axis `t('fifer.chart.axis')`) only when `trend.length >= 2`; table: Concerns, columns category/focus/severity/deduction/concern/details, rows sorted High, Medium, Low, others then deduction descending, `tones` High/Critical → `red`, Medium → `orange`, otherwise `undefined`, `sheet: 'Concerns'`; `notes: [t('fifer.note.scores')]` ("Scores and concerns are fifer's analysis, shown as exported").
- `cve`: title `messageTitle(host, t('fifer.title.cve', { count }))`; tiles total / critical+high counts (tone `primary`); `doughnut` per severity (CRITICAL `red`, HIGH `orange`, MEDIUM `accent`, LOW `muted`), only for non-zero severities; table CVE, CVSS, severity, published, summary sorted by CVSS descending, `sheet: 'CVEs'`; `notes: [t('fifer.note.cve')]` ("CVEs listed by the export for this product; applicability to this version is not stated").
- Both views with no fifer data (empty `concerns` / `cves`): zero counts, empty table, no chart, tones `primary` (Review Focus 1).

- [ ] **Step 1: Failing tests** (`fifer.test.ts` with `fiferSystem()` and `testCtx('en')` from `src/test/deck.ts`):
  - `fiferView`: 6 tiles, the four score tiles have `tone 'primary'` and values `'0.20'`, `'0.55'`, `'0.75'`, `'0.59'` (`fmt.num(…, 2)` rounding — assert whatever `fmt.num(0.585, 2)` returns); `concerns high` tile value `'1'`, tone `'red'`; table rows ordered High, Medium, Low with `tones` `['red','orange',undefined]` and `sheet 'Concerns'`; `charts[0]?.kind === 'line'`; `view.id === 's0-fifer'`; lifecycle fact `2030-06-30` present (format via `fmt.date`).
  - `cveView`: table first row CVE-2026-0001 (CVSS 9.8); doughnut slices for 3 severities with the tones above; `notes` has one entry.
  - Empty: a fifer system built from `fiferBytes({ Concerns: [headers only], 'PPDD CVEs': [headers only] })` → no tile has tone `'ok'`, `'red'`, `'orange'`; tables have 0 rows.
  - `build.test.ts`: `buildViews` of a fifer deck lists kinds `identity, fifer, cve` consecutively per system and no `fifer`/`cve` kind for an ASUP system; slide ids unique.
  - i18n parity test (existing) still passes with the new domain.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** views, keys, build wiring, i18n json (fr and en), register in `src/i18n/index.ts`.
- [ ] **Step 4: Run** `npx vitest run` → PASS; typecheck + biome.
- [ ] **Step 5: Commit** explicit paths — `feat(fifer): fifer and cve views`.

---

### Task 8: "Non fourni par cet export" post-pass

**Files:**
- Create: `src/engines/views/notProvided.ts`, `src/engines/views/notProvided.test.ts`
- Modify: `src/engines/views/build.ts` (apply the pass), `src/i18n/fr/fifer.json`, `src/i18n/en/fifer.json` (`fifer.notProvided.*`)

**Interfaces:**
- Consumes: `NotProvidedTopic` (T1), `View`, `emptyView` (helpers).
- Produces: `applyNotProvided(view: View, sys: SystemDeckData, t: Translate): View` — pure; identity for ASUP systems and for views not concerned.
  - Whole-view replacement when **all** listed topics are in `sys.fifer.notProvided`: `perf` ← `['perf']`, `diskPerf` ← `['disks']`, `errors` ← `['alerts', 'stability']`. The result keeps `id`, `kind`, `title`, and has exactly one tile `{ label: t('fifer.notProvided.label'), value: t('fifer.notProvided.value'), tone: 'unknown' }` and no charts/tables/facts/notes.
  - `hardware` (ports are provided): keep the view, prepend one `unknown` tile with label `t('fifer.notProvided.hardwareLabel')` (disks, enclosures, NVRAM) and the same value, and drop tables whose `sheet === 'Enclosures'`.
  - `buildViews` maps every detail view through it (`DETAIL_VIEWS[k](…)` → `applyNotProvided(view, sys, t)`).
  - Strings: value `fr` "Non fourni par cet export", `en` "Not provided by this export".

- [ ] **Step 1: Failing tests**:
  - For `fiferSystem()` and `testCtx('fr')`: views of kinds `perf`, `diskPerf`, `errors` each have `tiles.length === 1`, `tiles[0]?.tone === 'unknown'`, `tiles[0]?.value === 'Non fourni par cet export'`, `tables` `[]`, `charts` `[]`.
  - `hardware`: first tile `unknown`; no table with `sheet 'Enclosures'`; the `Ports` table remains.
  - Across **all** views of the fifer deck, any tile whose label concerns disks, alerts, perf has tone `'unknown'` (no `'ok'`): assert no tile in the `perf`/`diskPerf`/`errors`/`hardware` views has tone `'ok'`.
  - ASUP system (`richSystem()`): `applyNotProvided(view, sys, t)` returns the input unchanged for every kind (deep equality over `buildViews`).
  - Summary: the summary view of the fifer deck has no tile with tone `'ok'` for the disk/perf/alerts tiles (read `summary.ts` to find which tiles; they derive from `known`, so they should already be `unknown` — fix only if not).
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** as specified.
- [ ] **Step 4: Run** `npx vitest run` → PASS; typecheck + biome.
- [ ] **Step 5: Commit** — `feat(fifer): mark topics not provided by the export`.

---

### Task 9: Excel tabs, end-to-end, README

**Files:**
- Modify: `src/engines/export/xlsx/build.ts`, `src/i18n/fr/xlsx.json`, `src/i18n/en/xlsx.json`, `src/engines/export/xlsx/build.test.ts`, `README.md`
- Create: `src/test/fiferE2e.test.ts`

**Interfaces:**
- Consumes: everything above.
- Produces: tabs `Concerns` (system, systemSerial, category, focus, severity, deduction, concern, details) and `CVEs` (system, systemSerial, cve, cvss, severity, published, summary, url) in the workbook, added **only when at least one system has `fifer`** (existing ASUP workbook tests unchanged); header keys `xlsx.<key>` in both languages. Tab names are exactly `Concerns` and `CVEs` (the views cite them via `sheet`).

- [ ] **Step 1: Failing tests**:
  - `build.test.ts`: workbook of a fifer deck has sheets `Concerns` (3 data rows) and `CVEs` (3 data rows) with hostname in column A; an ASUP-only workbook has neither sheet.
  - `fiferE2e.test.ts`: (a) ingest `fiferBytes()` → `assembleDeckInput(result, { customer: '', lang: 'fr', annex: true }, now)` → `buildDeck(input, createT('fr'))` returns a non-empty buffer; `slideXml` text across slides contains `Non fourni par cet export`, `CVE-2026-0001` and `No retention lock`; slide count equals `buildViews(...).length`; (b) the same with `lang: 'en'` contains `Not provided by this export`; (c) a mixed deck (ASUP fixture + fifer) builds and has a fleet slide.
  - Dashboard (jsdom, pattern of `Dashboard.test.tsx`): after `addFiles([{ name: 'f.xlsx', bytes: fiferBytes() }])` the page contains `#s0-fifer` and `#s0-cve`; the `#s0-perf` section text contains the not-provided string.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the conditional tabs (reuse `colWidths`, autofilter and `perSystem` logic; add `Concerns`/`CVEs` to the per-system tab set only when present); add one README line under features ("Reads fifer Trending `.xlsx` exports: scores, concerns, CVEs").
- [ ] **Step 4: Run** the full gate: `npm run typecheck`, `./node_modules/.bin/biome check .`, `npx vitest run`, `npm run test:coverage` (≥ 75 %), `npm run build`, `npm outdated` (empty), `npm audit` (clean).
- [ ] **Step 5: Commit** explicit paths — `feat(fifer): excel tabs, end-to-end tests and readme`.
