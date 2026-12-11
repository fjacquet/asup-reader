# asup-reader P1 — Foundation & Parsing Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bootstrap the asup-reader repo and turn any set of Data Domain ASUP files (txt / gz / zip) into an in-memory, typed model grouped per system, inspectable through a `dump` CLI.

**Architecture:** Pure engines (vsizer layout): `decode` (bytes → text) → `parseAsup` (text → `AsupSnapshot`: preamble, identity, sections → subsections → generic tables) → `ingestAsups` (group by serial, dedupe by epoch, sort). No specific section parsers yet (P2), no export (P3), no UI (P4), no release tooling (P5).

**Tech Stack:** TypeScript strict, Vitest, Zod, fflate, tsx, Biome — versions copied from `/Users/fjacquet/Projects/vsizer/package.json`.

**Spec:** `docs/superpowers/specs/2026-12-11-asup-reader-design.md` (§3, §5.1, §2 multi-ASUP rules). Roadmap: P2 specific parsers + analytics + findings · P3 PPTX/XLSX + full CLI · P4 web UI · P5 delivery (vsizer-equivalent).

## Global Constraints

- No network call anywhere (engines and CLI). No `fetch`, no telemetry.
- `private/` is git-ignored **before the first commit** and never read by tests. Fixtures are hand-made, anonymised (serials `TST…`, hostnames `dd-test-*`).
- Conventions = vsizer `CLAUDE.md`: strict TS + `noUncheckedIndexedAccess`, `import type`, no enums/namespaces, Biome (single quotes, no semicolons, 2 spaces, 100 cols), tests next to source as `*.test.ts`, path aliases `@/*`, `@engines/*`, `@types/*`, `@utils/*` (sub-path always).
- Coverage ≥ 75% on `src/engines/**` and `src/utils/**`.
- A file that cannot be parsed never aborts the batch: it lands in `failedFiles`.

## Review Focus

1. **Non-ASUP file in the batch** (e.g. the user drops a Dell VtV `.xlsx` or a PDF next to ASUPs) → reported in `failedFiles` with reason `not-asup`, others still parsed. Test in Task 6.
2. **Same ASUP dropped twice / same file inside a zip and loose** → one snapshot. Test in Task 6.
3. **CRLF line endings** (file saved/forwarded from Windows mail) → identical model to LF. Test in Task 4.
4. **Truncated ASUP** (`Telemetry-Truncated: true` or file cut mid-section) → parsed as far as possible plus a warning, never throws. Test in Task 4.
5. **Full-size file** (~40k lines, 3 MB) → parse well under 2 s. Test in Task 4.

---

### Task 1: Bootstrap repository

**Files:**

- Create: `.gitignore`, `package.json`, `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `vitest.config.ts`, `biome.json`, `CLAUDE.md`, `docs/adr/0001-client-side-only-processing.md`, `docs/adr/0002-data-domain-only-scope.md`, `src/engines/smoke.test.ts`

- [ ] **Step 1: `git init`, then write `.gitignore`** = vsizer's `.gitignore` plus these lines at the top:

```
# Real customer ASUPs — never commit
private/
```

- [ ] **Step 2: Verify the ignore before anything is staged**

Run: `git check-ignore -v private/samples/anything.txt`
Expected: prints the `.gitignore` rule. Then `git status --porcelain | grep private` → no output.

- [ ] **Step 3: Write config files**
  - `package.json`: `name: "asup-reader"`, `private: true`, `version: "0.1.0"`, `type: "module"`, `bin: { "asup-dump": "src/cli/dump.ts" }`; scripts `typecheck` (`tsc --noEmit -p tsconfig.app.json`), `lint` (`biome check .`), `lint:fix`, `test`, `test:run`, `test:coverage`, `dump` (`tsx src/cli/dump.ts`). Dependencies: `zod`, `fflate`. DevDependencies: `typescript`, `vitest`, `@vitest/coverage-v8`, `tsx`, `@biomejs/biome`, `@types/node` — each at vsizer's version.
  - `tsconfig*.json`: copy vsizer's three files; in `tsconfig.app.json` drop `"types": ["vite/client"]` and `"jsx"` (re-added in P4) and keep only aliases `@/*`, `@engines/*`, `@types/*`, `@utils/*`. `tsconfig.node.json` includes `src/cli/**/*` only.
  - `vitest.config.ts`: vsizer's, with `environment: 'node'`, no `setupFiles`, same coverage block, the four aliases.
  - `biome.json`: copy vsizer's (drop the `css` block).
- [ ] **Step 4: Write `CLAUDE.md`** (≤ 40 lines): purpose (DD ASUP → customer deck, 100% client-side), commands, the `private/` rule, pointer to the spec and to `docs/adr/`, the conventions bullet above.
- [ ] **Step 5: Write ADRs** (Nygard format like vsizer `docs/adr/0001-*.md`): `0001` client-side only — rationale: ASUPs contain serials, hostnames, IPs, certificates, customer MTree names; CLI makes no network calls. `0002` Data Domain only — rationale from spec §2 non-goals.
- [ ] **Step 6: Smoke test** `src/engines/smoke.test.ts`: `expect(1 + 1).toBe(2)`.
- [ ] **Step 7: Install and verify**

Run: `npm install && npm run typecheck && npm run lint && npm run test:run`
Expected: all succeed, 1 test passed.

- [ ] **Step 8: Commit** (spec and this plan included)

```bash
git add .gitignore package.json package-lock.json tsconfig*.json vitest.config.ts biome.json CLAUDE.md docs src
git commit -m "chore: bootstrap asup-reader (vsizer toolchain, private/ ignored)"
```

---

### Task 2: Shared types + generic table parser

**Files:**

- Create: `src/types/asup.ts`, `src/engines/parser/genericTable.ts`, `src/engines/parser/genericTable.test.ts`
- Delete: `src/engines/smoke.test.ts`

**Interfaces:**

- Produces (`src/types/asup.ts`):

```ts
export interface Table {
  columns: string[]
  rows: string[][]
}
export interface Subsection {
  title: string
  lines: string[]
  tables: Table[]
}
export interface Section {
  name: string
  startLine: number
  lines: string[]
  subsections: Subsection[]
}
export interface ParseWarning {
  section?: string
  message: string
}
export interface AsupIdentity {
  serial: string
  chassisSerial?: string
  serviceTag?: string
  model: string
  ddosVersion: string
  hostname: string
  timeZone?: string
  generatedEpoch: number
  generatedOn: string
  haEnabled: boolean
  uptime?: string
}
export interface AsupSnapshot {
  fileName: string
  preamble: Record<string, string>
  identity: AsupIdentity
  sections: Section[]
  warnings: ParseWarning[]
}
export interface SystemHistory {
  serial: string
  snapshots: AsupSnapshot[]
  latest: AsupSnapshot
}
export interface FailedFile {
  file: string
  reason: 'not-asup' | 'no-identity' | 'unreadable'
  detail?: string
}
export interface IngestResult {
  systems: SystemHistory[]
  failedFiles: FailedFile[]
}
```

- Produces: `parseTables(lines: string[]): Table[]` in `genericTable.ts`.

Algorithm (not determined by the signature):

1. A **separator** line matches `/^\s*-+(\s+-+)+\s*$/` (≥ 2 dash runs). Column spans = start index of each dash run.
2. **Header** = lines directly above the separator, walking up while the line is non-blank **and** has non-empty text in ≥ 2 spans; max 3 lines. Column name = header slices joined by a single space, trimmed.
3. **Cell** = `line.slice(start_i, start_{i+1}).trim()`; last column runs to end of line.
4. **Rows** = lines after the separator until a blank line or another separator (that separator closes the table and is consumed). Scanning resumes after it for further tables.

- [ ] **Step 1: Write the failing tests** using these literal inputs:

```ts
const usage = [
  'Active Tier:',
  'Resource            Size GiB     Used GiB   Avail GiB   Use%   Cleanable GiB*',
  '----------------   ---------   ----------   ---------   ----   --------------',
  '/data: pre-comp            -   72646640.0           -      -                -',
  '/data: post-comp   1216983.5     788920.9    428062.7    65%          15424.2',
  '----------------   ---------   ----------   ---------   ----   --------------',
  ' * Estimated based on last cleaning of 2026/12/09 09:52:02.',
]
```

- `parses columns and ignores a one-span title line above the header`: columns `['Resource','Size GiB','Used GiB','Avail GiB','Use%','Cleanable GiB*']`.
- `parses rows until the closing separator`: 2 rows; `rows[1]` = `['/data: post-comp','1216983.5','788920.9','428062.7','65%','15424.2']`; footer line not a row.
- `merges a two-line header`: input `['                Pre-Comp   Post-Comp', 'Name               (GiB)       (GiB)', '-------------   ---------   ---------', 'a                     10           1']` → columns `['Name', 'Pre-Comp (GiB)', 'Post-Comp (GiB)']`.
- `last column runs to end of line`: header `Id   Message` / `--   -------` / `m0   EVT-REPL-00006: Sync-as-of time is more than 1051 hours ago.` → `rows[0][1]` is the full message.
- `finds two tables separated by a blank line` → length 2.
- `returns [] when there is no separator`, and for a lone `'--------------------'` underline.
- [ ] **Step 2: Run** `npx vitest run src/engines/parser/genericTable.test.ts` → FAIL (module missing).
- [ ] **Step 3: Implement** `parseTables` per the algorithm; delete the smoke test.
- [ ] **Step 4: Run** the same command → PASS. Then `npm run typecheck && npm run lint` → clean.
- [ ] **Step 5: Commit** `feat(parser): generic fixed-width table parser`.

---

### Task 3: Section and subsection splitting

**Files:**

- Create: `src/engines/parser/splitSections.ts`, `src/engines/parser/splitSections.test.ts`, `src/test/fixtures/asup-minimal.txt`

**Interfaces:**

- Consumes: `parseTables` (Task 2), types (Task 2).
- Produces:
  - `splitAsup(text: string): { preambleLines: string[]; sections: Section[] }` — normalises `\r\n` → `\n` first.
  - `splitSubsections(lines: string[]): Subsection[]`

Rules: section header = `/^={10}\s+(.+?)\s+={10}\s*$/`, name trimmed (`'SERVER USAGE   '` → `'SERVER USAGE'`); duplicate names kept as separate sections in file order; `startLine` 1-based. Subsection title = a non-blank line not starting with whitespace, immediately followed by a line matching `/^-{4,}\s*$/` (underline length is **not** required to match — real ASUPs mismatch). Lines before the first title form a subsection with `title: ''` (omitted if all blank). Each subsection gets `tables: parseTables(lines)`.

- [ ] **Step 1: Write the fixture** `src/test/fixtures/asup-minimal.txt` (exact content; anonymised excerpt of a real DD OS 8.3.1 ASUP):

```
Telemetry-Type: autosupport
Telemetry-Platform: dd
Telemetry-Serial: TST0000000001
Telemetry-Truncated: false


==========  GENERAL INFO  ==========
GENERATED_ON=Fri Dec 11 06:46:39 CET 2026
GENERATED_EPOCH_TIME=1796967999
TIME_ZONE=Europe/Zurich
VERSION=DD OS 8.3.1.20-1208918
SYSTEM_SERIALNO=TST0000000001
CHASSIS_SERIALNO=CHS0000000001
DELL_SERVICETAG=SVC0001
MODEL_NO=DD9900
HOSTNAME=dd-test-a
HA_ENABLED=false
UPTIME= 06:46:46 up 148 days, 20:54,  0 users,  load average: 51.13, 48.95, 45.04

Proactive Disk Check
--------------------
No drives have exceeded reliability thresholds for proactive maintenance.

==========  SERVER USAGE   ==========
GENERATED: 2026-12-11 06:46:58 CET

Active Tier:
Resource            Size GiB     Used GiB   Avail GiB   Use%   Cleanable GiB*
----------------   ---------   ----------   ---------   ----   --------------
/data: pre-comp            -   72646640.0           -      -                -
/data: post-comp   1216983.5     788920.9    428062.7    65%          15424.2
----------------   ---------   ----------   ---------   ----   --------------
 * Estimated based on last cleaning of 2026/12/09 09:52:02.

==========  GENERAL STATUS  ==========
GENERATED: 2026-12-11 06:46:59 CET

Current Alerts
--------------
Id       Post Time                  Severity   Class         Object       Message
------   ------------------------   --------   -----------   ----------   -------
m0-450   Fri Nov 27 11:58:49 2026   WARNING    Replication   context=13   EVT-REPL-00006: Sync-as-of time is more than 1051 hours ago.
------   ------------------------   --------   -----------   ----------   -------
There is 1 active alert.

==========  CLUSTER NOT ENABLED  ==========
==========  CLUSTER NOT ENABLED  ==========
```

- [ ] **Step 2: Write failing tests** (read the fixture with `readFileSync(new URL('../../test/fixtures/asup-minimal.txt', import.meta.url), 'utf8')`):
  - `splits preamble and sections`: `preambleLines` contains `'Telemetry-Serial: TST0000000001'`; section names `['GENERAL INFO','SERVER USAGE','GENERAL STATUS','CLUSTER NOT ENABLED','CLUSTER NOT ENABLED']`; `sections[1].startLine` = 24.
  - `finds titled subsections`: `GENERAL INFO` subsection titles `['', 'Proactive Disk Check']`; `GENERAL STATUS` → `['', 'Current Alerts']`.
  - `attaches tables`: `Current Alerts` has 1 table, `rows[0][2]` = `'WARNING'`, `rows[0][5]` starts with `'EVT-REPL-00006'`.
  - `does not treat table separators as underlines`: `SERVER USAGE` has exactly one subsection (`''`) holding 1 table.
  - `accepts an underline shorter than its title`: `splitSubsections(['SMT Tenant-Unit Show Detailed','-----------------------','x'])[0].title` = `'SMT Tenant-Unit Show Detailed'`.
- [ ] **Step 3: Run** `npx vitest run src/engines/parser/splitSections.test.ts` → FAIL.
- [ ] **Step 4: Implement** both functions.
- [ ] **Step 5: Run** → PASS; `npm run typecheck && npm run lint` clean.
- [ ] **Step 6: Commit** `feat(parser): split ASUP into sections and subsections`.

---

### Task 4: Identity and `parseAsup`

**Files:**

- Create: `src/engines/parser/schemas.ts`, `src/engines/parser/parseAsup.ts`, `src/engines/parser/parseAsup.test.ts`

**Interfaces:**

- Consumes: `splitAsup` (Task 3).
- Produces:
  - `identitySchema` (Zod) in `schemas.ts`: `serial` non-empty, `model` non-empty, `hostname` non-empty, `ddosVersion` non-empty, `generatedEpoch` positive int, `generatedOn` string, `haEnabled` boolean; optional fields as in `AsupIdentity`.
  - `class AsupParseError extends Error { reason: 'not-asup' | 'no-identity' }`
  - `parseAsup(fileName: string, text: string): AsupSnapshot` — throws `AsupParseError`.

Rules: preamble = `Key: Value` lines. Not an ASUP (`not-asup`) when neither `Telemetry-Type: autosupport` is in the preamble nor a `GENERAL INFO` section exists. Identity from `GENERAL INFO` `KEY=VALUE` lines (`/^([A-Z_]+)=(.*)$/`, values trimmed): `SYSTEM_SERIALNO` (fallback preamble `Telemetry-Serial`), `CHASSIS_SERIALNO`, `DELL_SERVICETAG`, `MODEL_NO`, `VERSION` with leading `DD OS ` stripped, `HOSTNAME`, `TIME_ZONE`, `GENERATED_EPOCH_TIME` (number), `GENERATED_ON`, `HA_ENABLED === 'true'`, `UPTIME`. Zod failure → `no-identity` with Zod message as `detail`-ready text. Warnings: `Telemetry-Truncated: true` → `{ message: 'truncated' }`; `haEnabled` → `{ message: 'ha-enabled-unsupported' }`; empty value for a known key is just omitted.

- [ ] **Step 1: Write failing tests**
  - `extracts identity`: `serial 'TST0000000001'`, `chassisSerial 'CHS0000000001'`, `serviceTag 'SVC0001'`, `model 'DD9900'`, `ddosVersion '8.3.1.20-1208918'`, `hostname 'dd-test-a'`, `generatedEpoch 1796967999`, `haEnabled false`, `uptime` starts with `'06:46:46 up 148 days'`.
  - `has no warnings for a clean file`: `warnings` = `[]`; `sections.length` = 5.
  - `CRLF gives the same snapshot`: `parseAsup('x', text.replaceAll('\n','\r\n'))` deep-equals the LF parse.
  - `flags truncated`: fixture with `Telemetry-Truncated: true` and cut after line 30 → warning `'truncated'`, `identity.serial` still `'TST0000000001'`, does not throw.
  - `rejects non-ASUP text`: `'hello world'` → throws `AsupParseError` with `reason 'not-asup'`.
  - `rejects ASUP without serial`: fixture with both serial lines removed → `reason 'no-identity'`.
  - `parses a full-size file quickly`: fixture with the `SERVER USAGE` section body repeated to ≥ 40 000 lines; `parseAsup` completes in < 2000 ms (`performance.now()`).
- [ ] **Step 2: Run** `npx vitest run src/engines/parser/parseAsup.test.ts` → FAIL.
- [ ] **Step 3: Implement** `schemas.ts` and `parseAsup.ts`.
- [ ] **Step 4: Run** → PASS; typecheck + lint clean.
- [ ] **Step 5: Commit** `feat(parser): ASUP identity and snapshot parsing`.

---

### Task 5: Input decoding (txt / gz / zip)

**Files:**

- Create: `src/engines/parser/decode.ts`, `src/engines/parser/decode.test.ts`

**Interfaces:**

- Produces: `decodeInput(name: string, bytes: Uint8Array): { name: string; text: string }[]`

Rules: gzip magic `1f 8b` → `gunzipSync` (fflate), name without `.gz`. Zip magic `50 4b 03 04` → `unzipSync`, keep entries ending in `.txt` (case-insensitive) or with no extension, each decoded recursively (a `.gz` inside a zip works); entry name = `zipName/entryPath`. Otherwise UTF-8 `TextDecoder` (non-fatal). Corrupt archive → throws `Error('unreadable: …')`.

- [ ] **Step 1: Write failing tests** (build inputs with fflate `gzipSync`, `zipSync`, `strToU8`):
  - `passes plain text through` → `[{ name: 'a.txt', text: 'abc' }]`.
  - `gunzips` `a.txt.gz` → name `'a.txt'`, original text.
  - `unzips txt entries only`: zip `{ 'x/a.txt', 'b.TXT', 'c.pdf' }` → names `['bundle.zip/x/a.txt','bundle.zip/b.TXT']`.
  - `throws unreadable on a truncated zip` (first 10 bytes of a valid zip) → message starts with `'unreadable'`.
- [ ] **Step 2: Run** `npx vitest run src/engines/parser/decode.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** → PASS; typecheck + lint clean.
- [ ] **Step 5: Commit** `feat(parser): decode txt, gz and zip inputs`.

---

### Task 6: Ingest — group, dedupe, sort

**Files:**

- Create: `src/engines/ingest.ts`, `src/engines/ingest.test.ts`

**Interfaces:**

- Consumes: `decodeInput` (Task 5), `parseAsup`, `AsupParseError` (Task 4).
- Produces: `ingestAsups(files: { name: string; bytes: Uint8Array }[]): IngestResult`

Rules: every decoded text goes through `parseAsup`; `AsupParseError` → `failedFiles` with its `reason`; decode error → `reason 'unreadable'`, `detail` = message. Group by `identity.serial`; within a group drop snapshots whose `generatedEpoch` is already present (keep the first seen); sort ascending by `generatedEpoch`; `latest` = last. Systems sorted by `latest.identity.hostname`.

- [ ] **Step 1: Write failing tests** (fixture variants built in the test by string replacement of serial / hostname / epoch):
  - `groups two systems`: serials `TST…01` (`dd-test-a`) and `TST…02` (`dd-test-b`) → 2 systems, order `dd-test-a`, `dd-test-b`.
  - `dedupes the same ASUP dropped twice` → 1 system, 1 snapshot.
  - `dedupes an ASUP present loose and inside a zip` → 1 snapshot.
  - `sorts snapshots and picks latest`: epochs 1796967999 then 1796000000 supplied in that order → `snapshots[0].identity.generatedEpoch` = 1796000000, `latest` epoch = 1796967999.
  - `keeps going past non-ASUP files`: batch `[fixture, { name: 'report.xlsx', bytes: zipSync({ 'xl/workbook.xml': strToU8('<x/>') }) }, { name: 'notes.pdf', bytes: strToU8('%PDF-1.7') }]` → 1 system; `failedFiles` = `[{ file: 'report.xlsx', reason: 'not-asup' }, { file: 'notes.pdf', reason: 'not-asup' }]` (a zip yielding zero text entries is reported as `not-asup` under the zip's name).
  - `reports unreadable archives`: first 10 bytes of a valid zip → `reason 'unreadable'`.
- [ ] **Step 2: Run** `npx vitest run src/engines/ingest.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:coverage` → PASS, engines coverage ≥ 75%.
- [ ] **Step 5: Commit** `feat: ingest ASUP batches grouped per system`.

---

### Task 7: `asup-dump` CLI + real-sample check

**Files:**

- Create: `src/cli/dump.ts`, `src/cli/dump.test.ts`

**Interfaces:**

- Consumes: `ingestAsups` (Task 6).
- Produces: `runCli(argv: string[]): Promise<number>` (exit code), same structure as vsizer `src/cli/pptx.ts` (manual arg parsing, entry guard `process.argv[1]?.endsWith('dump.ts')`).

Usage: `asup-dump <file...> [--json out.json] [--quiet]`. No file → usage on stderr, exit 2. For each system print one line:
`<serial>  <hostname>  <model>  DD OS <ddosVersion>  snapshots=<n>  sections=<n>  tables=<n>  warnings=<n>` (counts from `latest`; `tables` = total tables across subsections). Each failed file → stderr `skipped <file>: <reason>` unless `--quiet`. `--json` writes `JSON.stringify(result, null, 2)`. Exit 0 if ≥ 1 system, 1 otherwise.

- [ ] **Step 1: Write failing tests** (spy on `process.stdout.write` / `process.stderr.write`):
  - `prints usage and exits 2 without files`.
  - `summarises the fixture`: stdout contains `'TST0000000001  dd-test-a  DD9900  DD OS 8.3.1.20-1208918  snapshots=1  sections=5  tables=2  warnings=0'`, exit 0.
  - `exits 1 and reports a non-ASUP file`: a temp text file `'hello'` → stderr contains `'not-asup'`, exit 1.
  - `writes JSON with --json` to a temp path; parsed JSON has `systems[0].serial === 'TST0000000001'`.
- [ ] **Step 2: Run** `npx vitest run src/cli/dump.test.ts` → FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run test:run && npm run typecheck && npm run lint` → all PASS.
- [ ] **Step 5: Real-sample check (local only, output not committed)**

Run: `npm run dump -- private/samples/*.txt`
Expected: exit 0, **at least one** system line, each with `snapshots≥1` and `sections>0`, no exception. Do not hard-code serials, hostnames or counts: the sample folder content changes over time. Then run once more with every file in the folder (`private/samples/*`) → non-ASUP files (e.g. a VtV `.xlsx`) are reported `skipped …: not-asup` and the same systems are still listed.

- [ ] **Step 6: Commit** `feat(cli): asup-dump summary and JSON export`.
