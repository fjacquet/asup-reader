# Fifer import — design

Date: 2026-12-12. Status: awaiting approval.

## Intent

The fifer tool produces exactly one artifact: a "Trending" Excel workbook (35 sheets). Today that
file cannot be loaded. The user wants the same customer **PPTX deck** (and web dashboard) built from
that workbook alone, with its values. No ASUP file accompanies it.

## Goals

- Drop a fifer `.xlsx` in the DropZone; get the same deck and web views as for an ASUP.
- Show fifer's own analysis as-is, labelled as fifer's: Security / Operations / Configuration
  scores, Risk Factor, Concerns table, CVEs, lifecycle dates (model and DDOS end of support, contract).
- Topics fifer does not carry — disks, enclosures, performance, alerts (also stability, NVRAM) —
  render a clear **"Non fourni par cet export"** state (tone `unknown`), never green, never empty-as-fine.
- Our own findings still run, on the facts the export does carry.
- Still 100% client-side. No new dependency: `xlsx` (SheetJS) and `fflate` are already in `package.json`.

## Non-goals

- Merging an ASUP and a fifer export of the same system (they appear as two systems).
- Writing fifer files; reading anything outside the sheets listed in the appendix.
- Re-computing or re-interpreting fifer's scores.

## Anti-goals

- An unknown shown as a fact, or as OK (project invariant).
- Customer data in the repo. Fixtures are synthetic, built in tests with SheetJS.

## Approaches considered

- **A. Adapter xlsx → `Facts` (chosen by the user).** New parser + extractors fill the existing
  `Facts`; views, deck and web are reused; a few new views for fifer-only data.
- B. Parallel pipeline (own facts + views): duplicates the deck code. Rejected.
- C. Convert xlsx to fake ASUP text: lossy, fragile, loses Concerns/CVEs. Rejected.

## Design

**Detection.** `ingest` sniffs the container: a zip holding `xl/workbook.xml` with sheets
`System Detail` **and** `Concerns` is a fifer export. Anything else keeps today's behaviour
(`not-asup`; our own exported workbook has a `Systems` sheet and is not mistaken for fifer).

**Parse (pure, `src/engines/parser/fifer.ts`).** SheetJS reads the sheets into `string[][]` per sheet
name; Zod validates identity at the boundary (hostname, serial, model, version, report time).
Excel date serials → ISO dates (1900 system, epoch 1899-12-30). Key/value sheets
(`Metric`/`Value`) become a lookup; table sheets keep header-keyed rows.

**Facts (pure, `src/engines/facts/fifer/*`).** Fill the existing `Facts` types:
capacity, compression, availability, `consumptionWeekly`, licenses, mtrees, ports, routes,
replication, certificates, security, ntp. `*(TB)` columns are **decimal TB**; convert with
`TB × 1e12 / 2^30` to GiB. (Checked: `Capacity Licenses` carries both TiB and TB and their ratio is
1.0995; active-tier size is below usable TB, impossible if read as TiB.) Missing data stays
`undefined` / not provided.

**Model.** `SystemDeckData` gains `source: 'asup' | 'fifer'` and `fifer?: FiferExtras`
(`scores`, `riskFactor`, `concerns[]`, `cves[]`, `lifecycle`, `customer`, `notProvided: Topic[]`).
`history` is synthesized: one snapshot, `sections: []`, identity from System Detail — so every
`sys.history.latest.identity` consumer is unchanged, and annex views are empty for fifer.
`analyzeFifer(export, now)` returns the same `SystemAnalysis` (facts, capacity series, projection,
findings). `IngestResult` carries fifer systems; `assembleDeckInput` builds both kinds.

**Views (pure, shared by deck and web).**
- New `fifer` view: score tiles (raw value as exported, **no tone** — direction of the scale is
  not documented), Concerns table (category, focus, severity, deduction, concern, details).
  Severity tone: High/Critical → red, Medium → orange, anything else → neutral, text verbatim.
- New `cve` view: counts per severity (doughnut) + top rows by CVSS (deck truncates, with a note
  naming the Excel tab; the workbook gets the full list). Label neutrally ("CVEs listed by the
  export for this product"); applicability to this version is not stated, so no exposure claim.
- Lifecycle dates as facts on the identity/fifer view.
- Disks, enclosures, perf, diskPerf, errors/alerts views: when the topic is in `notProvided`, the
  builder returns the view with one `unknown` tile "Non fourni par cet export" and no tables.
- `DETAIL_KEYS` per source: fifer-only views appear only for `source === 'fifer'`.
- Concerns/CVE text is English data, shown verbatim in fr and en decks. UI strings keep fr/en parity.

**UI/CLI.** DropZone accepts `.xlsx`; `deck` CLI accepts a fifer file. Excel export gains
Concerns and CVEs sheets for fifer systems.

**Capacity.** Export gives few weekly points (3 in the sample). `projectCapacity` runs only if it has
enough points; otherwise projection is `undefined` (unknown), and fifer's own projection series is
shown, labelled as fifer's.

**Same system twice.** Two fifer files with the same serial: keep the latest by report time.

## Constraints

Strict TS, Biome, engines pure, tests next to source, coverage ≥ 75%, `npm outdated` empty and
`npm audit` clean before the PR. `private/` is never read by subagents, never copied: the appendix
below is the only schema source for implementers. Merges use `--merge`, never squash.

## Left to the builder

Exact extractor field mapping per the appendix; the Zod schema; slide layout of the two new views
within the existing theme/primitives; test fixture generator; i18n key names; exact truncation counts.

## Risks

- A fact helper must distinguish "empty list" from "not provided" for the five topics; today
  `[]` is ambiguous in views (verify each affected view and finding rule has a test with `notProvided`).
- Findings rules must not fire on absent topics (e.g. no disk rule when disks are not provided).

## Appendix — export schema (labels only)

Key/value sheets (columns `Metric`, `Value`): **System Detail** (Hostname, Customer Name, System
Model Number, System Serial Number, Service Tag, Chassis Serial Number, Security/Operations/
Configuration Score, Risk Factor, System Version, HA Enabled, System Availability (+ Excluding
Controlled Downtime), Filesystem Availability (+ Excluding…), Time Zone, Report Generation Time,
Model/DDOS End of Support and related dates, Contract Start/End); **Security Configuration**
(Retention Lock and Secure Snapshot counts, TLS Version, FIPS, SSO/MFA flags, DDBOOST encryption,
syslog…); **General Configuration** (Support Assist, SNMP, NTP, DNS, encryption, protocol enable
flags…); **Active Tier Detail** (licensing, installed/maximum capacity, pre/post-comp used and size,
used percent, reduction ratio, GC dates, cleanable, last 24h/7d comp); **Physical Server Detail**;
**CIFS Services**; **DDBOOST Options**.

Table sheets (header row, then rows): **Concerns** (Category, Focus Area, Severity, Deduction,
Concern, Details); **Mtrees** (MTree Name, Status, Pre-Comp (TB), Retention Lock Status/Mode,
Total/Not Expired/Expired Snapshots, Active Pre/Post-Comp and factors 24h/7d, quotas, …);
**Mtree Replication** (Context, Mode, Source/Destination Host and Path, Enabled, Encryption, State,
Error, Connection Status, Minutes Since Last Sync, …); **IP Connections** (Port, Speed, State,
IPv4 Address, MTU, packets/errors/dropped, Link Status, …); **IP v4/v6 Routing Table**;
**Certificates** and **Admin Access Trust** (Subject/Issued To, Type, Valid From, Valid Until);
**Capacity Licenses** (Feature, Usable Capacity TiB/TB, Raw Capacity TB, License Type/State,
Expiration Date); **Feature Licenses**; **Upgrade History**; **Users**; **NFS Mounts**;
**DDBOOST Clients**; **PPDD CVEs** (CVE, CVSS, Severity, Published, Summary, URL);
**System Parameters**.

Time series (first column `Date`; Excel serial dates on the dashboard sheets, ISO on the others):
**Active Tier Dashboard** (pre/post-comp used and size, reduction ratio, file count, 24h/7d,
Available/Data/Repl/Ovhd/Cleaned (TB)); **Active Tier Dashboard Data 1** (post-comp used/size,
80%/90% utilization lines, projected used); **Data 2** (capacity per horizon, 1 day … > 1 year);
**Mtree Logical Usage / Logical Ingest / Post-Comp Ingest History** (one column per mtree);
**IP Transmit/Receive History, Errors, Dropped** (one column per port).

Not carried by the export: disks, enclosures, performance samples, alerts, stability, NVRAM.
