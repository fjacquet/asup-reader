# asup-reader — Design

Date: 2026-12-11
Status: draft, pending approval (rev. 2: VtV reference folded in)
Reference architecture: `/Users/fjacquet/Projects/vsizer`

## 1. Intent

Turn Dell **Data Domain AutoSupport (ASUP)** files into a **customer-facing PowerPoint deck**
that:

- **proves the value** of the system (logical data protected vs physical consumed, dedup factor,
  availability, immutability),
- **shows the problems** (alerts, replication lag, disk health, expiring certificates, crashes…),
- **gives a full picture** of capacity, performance, hardware and inventory.

The user is a presales / TAM-type person preparing a deck for a customer. The deck is presented
by that person; the tool supplies facts and visual thresholds, never written recommendations.

"Show everything" is an explicit requirement: nothing in the ASUP is hidden from the deck, including
internal crashes and tool failures (e.g. the upgrade-statistics script traceback).

## 2. Goals / non-goals / anti-goals

**Goals**

- Parse DD OS ASUP text files (format `Telemetry-Format: hrf`, 47 `==========  NAME  ==========`
  sections, ~35k lines / ~3 MB each).
- Accept **several ASUPs at once**: several systems (e.g. HA/paired nodes `-00a` / `-00b`) and/or
  several points in time for the same system. Group by `SYSTEM_SERIALNO`, order by
  `GENERATED_EPOCH_TIME`, drop exact duplicates (same serial + same epoch). Checked on the
  samples: the two nodes `-00a` / `-00b` have distinct serials and `HA_ENABLED=false`, so they
  are two independent systems; no HA-pair level is needed. (If an `HA_ENABLED=true` ASUP ever
  appears, flag it as a parse warning; out of scope for v1.)
- Produce a PPTX deck: thematic synthesis per system + exhaustive per-section annex.
- Produce an Excel (xlsx) workbook with full detail (inventory, truncated sections in full).
- FR + EN.
- Browser app + headless CLI producing an identical deck (vsizer pattern).

**Non-goals**

- Other platforms (PowerStore, PowerScale, Unity, NetApp…). Data Domain only, deep. No platform
  adapter abstraction.
- Persistent history/database across sessions. Time series = files uploaded together in one
  session.
- Written recommendations, sizing advice, "good/bad" verdicts in slide text.
- Live connection to systems (REST/SSH). Input is files only.
- Reading Dell VtV xlsx reports (reference only, see 5.4).
- Facts that need external knowledge: CVEs per DD OS version, model / DD OS end-of-life dates,
  "days behind latest code". Not in the ASUP; no embedded catalogue in v1.
- Scores / risk factors.

**Anti-goals (failure even if it "works")**

- ASUP content leaving the client (serials, hostnames, certificates, customer MTree names, IPs).
- A deck that silently drops data: anything not shown on a slide must be flagged as truncated and
  be present in the Excel.
- Thresholds whose rule is invisible to the reader.

## 3. Constraints (inherited from vsizer, same reasons)

- **100% client-side** (vsizer ADR 0001): no network call carries file bytes or parsed content.
  CLI runs locally with no network.
- **Memory-only state** (vsizer ADR 0004): no `localStorage`/URL persistence of parsed data.
- Pure, side-effect-free engines in `src/engines/`, coverage-gated (≥75%, vsizer ADR 0005).
- Zod validation at the parse boundary.
- Same stack and tooling as vsizer: React 19 + TS strict + Vite, Zustand, pptxgenjs, SheetJS
  (official tarball, vsizer ADR 0002), i18next, Tailwind, Biome, Vitest, tsx CLI, same path
  aliases and conventions (see vsizer `CLAUDE.md`).
- Sample ASUPs in `private/samples/` are real customer data: never committed, never used verbatim
  as test fixtures. Test fixtures are hand-made, anonymised excerpts.

## 4. Approaches considered

|       | Approach                                                       | Trade-off                                                                                                                                                                              |
| ----- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A     | One slide per ASUP section (mirror) via a generic table parser | Exhaustive and mechanical, but follows DD's internal structure, not the customer story; value and risks scattered                                                                      |
| B     | Thematic slides only (~12–15 per system)                       | Short and punchy, but violates "show everything"                                                                                                                                       |
| **C** | **Thematic synthesis + exhaustive per-section annex**          | **Chosen.** Story first, completeness after; effort concentrated on high-value parsers; cost: two mechanisms (specific + generic) and a long deck (annex can be toggled off at export) |

## 5. Design

### 5.1 Pipeline

```
files ──► splitSections ──► per-section parsers ──► AsupSnapshot (Zod)
                                                        │
          group by serial, sort by epoch, dedupe ◄──────┘
                         │
                 SystemHistory[]  ──► analytics (trends, projection, thresholds)
                         │
          ┌──────────────┴──────────────┐
      buildPptx (synthesis + annex)   buildXlsx (full detail)
```

Engines layout (mirrors vsizer):

- `engines/parser/` — `splitSections` (header lines `^==========\s+(.+?)\s+==========$`; also
  the `Telemetry-*` preamble and `GENERAL INFO` key=value block), `subsections` (title line
  followed by an equal-length dashes underline), `genericTable` (column boundaries inferred from
  the `----   ----` separator line; multi-line headers merged), `sections/*.ts` specific parsers,
  `schemas.ts`.
- `engines/model/` — group/sort/dedupe into `SystemHistory`.
- `engines/analytics/` — capacity projection, dedup trends, threshold evaluation, attention list.
- `engines/export/pptx/` and `engines/export/xlsx/`.

Unknown or unparseable content never throws away the file: a section that fails its specific
parser falls back to the generic parser, then to raw text (first 5 lines + truncation note).
Parse warnings are collected and shown in the UI and on an annex slide.

### 5.2 Specific parsers (high value)

Source names are ASUP section / subsection titles as seen in DD OS 8.3.1.20 samples.

| Domain        | Source                                                                                                                                                                                                                                                                                                                                                                                   | Extracted                                                                                                                                       |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| Identity      | preamble, `GENERAL INFO`, `DETAILED-VERSION`                                                                                                                                                                                                                                                                                                                                             | serial, chassis serial, service tag, model, DD OS version, hostname, timezone, generated epoch, uptime, FS uptime, HA flag                      |
| Value         | `SERVER USAGE`, `Filesys Compression`, `File System Compression (total/7d/24h)`, `Mtree Show Compression`                                                                                                                                                                                                                                                                                | pre-comp, post-comp, global/local/total factor, reduction %, per-MTree factors                                                                  |
| Value / cyber | `Mtree List`, `Mtree Retention-lock Status`, `Snapshot List Summary`, `Filesystem Encryption Status`                                                                                                                                                                                                                                                                                     | MTrees and status, retention-lock mode, snapshot counts and retention, encryption on/off                                                        |
| Availability  | `System Availability Metric`, `Filesystem startup and shutdown times`                                                                                                                                                                                                                                                                                                                    | system / FS availability since date                                                                                                             |
| Capacity      | `SERVER USAGE`, daily + weekly consumption tables (printed inside the `CLOUD TIER INFORMATION` section block but they describe the **Active Tier**: Available matches `SERVER USAGE` /data post-comp avail), `Licenses`, `Filesystem Cleaning Configuration`                                                                                                                             | size/used/avail/cleanable; daily (~14 d) and weekly (~3 months) Available/Consumed/Data/Repl/Ovhd/Cleaned; licensed capacity; cleaning schedule |
| Performance   | `SYSTEM SHOW PERFORMANCE` (legacy / custom / fsop), `Disk Show Performance`, `DDBOOST Stats`, `NFS Show Detailed-Stats`, `QOS INFO`                                                                                                                                                                                                                                                      | 10-min series over 24 h (read/write/repl MB/s, ops/s, streams, cache miss); per-disk latency/IOPS/busy; protocol counters                       |
| Replication   | `Replication Status`, `Replication Data Transferred over 24hr`, `Replication Detailed History`, DDBoost file-replication history                                                                                                                                                                                                                                                         | contexts, sync-as-of / lag, volumes pre/post-comp and network                                                                                   |
| Errors        | `Current Alerts`, `Alerts History`, `Recent Alerts and Log Messages`, `MESSAGES`, `KERNEL ERRORS`, `PCI and MEMORY ERRORS`, `CORRECTABLE ERROR MONITORING`, `CRASH INFORMATION`, `DIAGNOSTICS LOG`, `Proactive Disk Check`, `Disk Read Error History`, `SSM Fault Mgmt Events`, `Net Show Stats` errors, `Net Troubleshooting Duplicate-IP`, `System Upgrade History` (incl. tracebacks) | alert id/time/severity/class/object/message (`EVT-*` codes), error counts per source                                                            |
| Hardware      | `Enclosure Show Summary/All/Misconfiguration/Topology`, `Disk Status`, `Disk Show Hardware`, `Disk Show Reliability-Data`, `NVRAM Status`, `Hardware VPD Information`, `Net Show Hardware`, `Disk Multipath Status`                                                                                                                                                                      | enclosures, disks (model/firmware/serial/capacity/type/state/temp/reallocated), NVRAM, BIOS/CPU/DIMM/BMC, ports/link state                      |
| Security      | `Adminaccess Trust Show`, `Adminaccess Certificate Show Detailed Host/CA`, `Ntp Status`                                                                                                                                                                                                                                                                                                  | certificate subjects and expiry dates, NTP state                                                                                                |

Everything else goes through the generic parser and appears only in the annex + Excel.

### 5.3 Analytics

- **Capacity projection**: linear fit of post-comp used over time. Sources, merged and deduplicated
  by date: weekly + daily consumption tables from every uploaded ASUP of the system, plus each
  ASUP's own `SERVER USAGE` point. Outputs net growth/day (with and without cleaning), cleaning
  reclaimed per run, replication share of consumption, projected date of reaching 100% and the
  threshold %. Show the fit window and number of points on the slide. Fewer than 3 points → no
  projection, shown as "insufficient history".
- **Dedup trend**: total-comp factor per point over time.
- **Scope: Active Tier only.** Cloud Tier is disabled on the samples (`Cloud feature is disabled.`);
  its status is shown as a fact on the capacity slide, with no Cloud Tier parser, projection or
  licence comparison.
- **Multi-ASUP** (builder's call, approved via review): the **latest** ASUP of a system feeds
  every point-in-time view: identity, hardware, disks, certificates, current alerts, attention
  list, annex (one annex per system, never per ASUP) and Excel section tabs. Older ASUPs only
  contribute time series and alert history. A threshold hit that cleared in the latest ASUP is not
  in the attention list.
- **Multi-ASUP series**: when several ASUPs of one system are present, series are concatenated by
  timestamp (24 h perf windows become multi-day), alerts are deduplicated by alert id.

### 5.4 Findings catalogue and thresholds (visual only)

**Prior art.** Dell's _PPDD VtV Trending_ xlsx report (one sample seen, for `-00b`) lists ~25
"Concerns" per system, each with Category (Security / Configuration / Operations), Focus Area,
Severity and a score deduction. It is a **reference only**: the tool does not read VtV files. We
model our catalogue on its categories and reproduce every concern that the ASUP alone can support.

Rules live in one engine module. Each rule has: id, category, focus area, level (orange/red),
i18n label, a readable condition printed in the legend of the attention slide, and the ASUP
source section. No scores, no aggregate risk factor, no remediation text (ADR 0003 spirit: the
finding is a fact, the advice is the presenter's).

Initial catalogue (builder confirms each source exists in the ASUP; a rule with no ASUP source is
dropped and listed in the ADR as "not covered"; values tunable, kept in one table + ADR):

| Category / focus          | Rule                                                                           | Orange                        | Red                    | Likely ASUP source                                                     |
| ------------------------- | ------------------------------------------------------------------------------ | ----------------------------- | ---------------------- | ---------------------------------------------------------------------- |
| Ops / Capacity            | Active tier used %                                                             | ≥ 80                          | ≥ 90                   | `SERVER USAGE`                                                         |
| Ops / Capacity            | Projected full date                                                            | < 12 months                   | < 6 months             | consumption tables                                                     |
| Ops / Capacity            | Licensed capacity < installed physical capacity                                | yes                           | —                      | `Licenses`, enclosures                                                 |
| Ops / Data reduction      | MTree receiving pre-compressed/encrypted data (local-comp ≈ 1, total-comp low) | factor < 2                    | —                      | `Mtree Show Compression`                                               |
| Ops / Replication         | Replication lag (sync-as-of)                                                   | > 24 h                        | > 168 h                | `Replication Status`                                                   |
| Ops / Alerts              | Active alerts                                                                  | any WARNING                   | any CRITICAL/EMERGENCY | `Current Alerts`                                                       |
| Ops / Hardware            | Disk reallocated sectors / recovered read errors                               | > 0                           | failed/absent disk     | `Disk Show Reliability-Data`, `Disk Read Error History`, `Disk Status` |
| Ops / Hardware            | Disk temperature                                                               | ≥ 45 °C                       | ≥ 55 °C                | `Disk Show Reliability-Data`                                           |
| Ops / Stability           | Crash entries, kernel / PCI / memory errors                                    | > 0                           | —                      | `CRASH INFORMATION`, `KERNEL ERRORS`, `PCI and MEMORY ERRORS`          |
| Ops / Networking          | Dropped receive packets / errors per port                                      | > 0 above a builder-set floor | —                      | `Net Show Stats`                                                       |
| Config / Networking       | Configured port link down                                                      | yes                           | —                      | `Net Show Hardware`                                                    |
| Config / Networking       | Non-standard MTU (not 1500/9000)                                               | yes                           | —                      | `Net Show Config`                                                      |
| Config / Networking       | Default route on a slower port than the fastest available                      | yes                           | —                      | `Net Route Show`, `Net Show Hardware`                                  |
| Config / Time             | NTP not synchronised                                                           | yes                           | —                      | `Ntp Status`                                                           |
| Security / Resilience     | % MTrees with retention-lock                                                   | < 100 %                       | 0 %                    | `Mtree Retention-lock Status`                                          |
| Security / Encryption     | Active tier encryption disabled                                                | yes                           | —                      | `Filesystem Encryption Status`                                         |
| Security / Encryption     | DDBoost clients without encryption                                             | > 0 %                         | 100 %                  | DDBoost clients table                                                  |
| Security / Encryption     | DDBoost file-replication encryption disabled                                   | yes                           | —                      | `DDBOOST File-Replication Option Show`                                 |
| Security / Authentication | MFA not enforced                                                               | yes                           | —                      | registry `security.mfa.*`                                              |
| Security / Attack surface | Insecure protocols enabled (scp, telnet, ftp, http…)                           | yes                           | —                      | `Adminaccess`                                                          |
| Security / Crypto         | FIPS disabled, TLS < 1.2                                                       | FIPS off                      | TLS < 1.2              | `Adminaccess Option Show`                                              |
| Security / Observability  | Syslog forwarding disabled                                                     | yes                           | —                      | registry / log config                                                  |
| Security / Certificates   | Certificate expiry                                                             | < 90 days                     | < 30 days or expired   | `Adminaccess Certificate Show`, `Adminaccess Trust Show`               |

The "Points d'attention" slide lists every hit grouped by category, with value, rule, and source
section. No prose beyond that.

### 5.5 Deck structure

1. Title — customer name (free text typed in UI/CLI flag), date, systems count, period covered.
2. Fleet overview — one row per system: hostname, model, DD OS, uptime, used %, total factor,
   alert count, colored status.
3. Fleet attention summary — counts per system per level.

Per system (thematic synthesis, ~12 slides):
4. Identity & availability
5. Value — logical vs physical, total/global/local factors, reduction %, availability
6. Value by workload — MTree compression ranking
7. Cyber resilience — retention-lock, snapshots, encryption
8. Capacity now — used/avail/cleanable, licensed vs installed
9. Capacity trend & projection — chart + projected date
10. Performance 24 h (or multi-day) — throughput / ops / streams charts
11. Disk performance — latency/busy by tier (SSD vs HDD), outliers
12. Replication — contexts, lag, volumes
13. Errors & alerts — active + history + error counters
14. Hardware — enclosures, disks state, NVRAM, ports
15. Security — certificates, NTP
16. Points d'attention — all threshold hits

Annex per system (toggle at export, on by default): one slide per ASUP section, in file order.
Table = generic parse; when a section exceeds one slide, show a summary if a specific parser
exists, else the **first 5 rows/lines** plus "Tronqué — N lignes au total, voir Excel, onglet X".
Final annex slide: parse warnings.

Style: vsizer light palette and pptxgenjs native charts; factual titles (vsizer ADR 0003 applies to
text; color thresholds are the only judgement and are documented).

### 5.6 Excel export

One workbook: `Systems`, `Alerts`, `Disks`, `Enclosures`, `Hardware VPD`, `Licenses`, `MTrees`,
`Capacity history`, `Performance`, `Replication`, `Certificates`, `Attention`, plus one tab per
truncated section with full raw content (one line per row; tables split into columns when the
generic parser succeeded). Sheet names ≤ 31 chars.

### 5.7 UI

vsizer two-state layout: drop zone (multi-file) → dashboard listing systems, ASUP points per
system, attention summary, parse warnings; export panel with customer name, language, annex
toggle, "Download PPTX", "Download Excel". No drill-down.

### 5.8 CLI

`npm run deck -- <file...> [--out deck.pptx] [--xlsx out.xlsx] [--lang fr|en] [--customer "X"]
[--no-annex] [--quiet]` — same engines, same deck as the app.

### 5.9 Delivery & release (decided: same as vsizer)

Reproduce vsizer's full delivery setup, adapted to the new name/base path:

- GitHub Actions CI `typecheck → lint → test:run → build`, deploy `dist/` to GitHub Pages.
- Container image distribution (vsizer ADR 0013, 0019).
- PWA offline app shell (vsizer ADR 0018).
- CSP meta for Pages + dependency currency (vsizer ADR 0020): `connect-src` must forbid any
  outbound fetch, enforcing the client-side-only invariant.
- Security audit and supply-chain policy, strict audit gates on all deps (vsizer ADR 0015, 0016),
  osv-scanner config.
- `private/` git-ignored from the first commit.

## 6. Left to the builder

- Exact column boundary heuristics of the generic parser; per-section quirks (multi-line headers,
  wrapped cells, continuation rows such as replication history rows with blank date).
- Chart types per slide within the vsizer visual language.
- Exact threshold values within the table above, provided they stay in one module + ADR.
- How a section that "doesn't fit" is measured (row count vs rendered height).
- ADRs to write: client-side only (copy of vsizer 0001 rationale), memory-only, thresholds,
  annex truncation rule, DD-only scope.

## 7. Open items

- Input packaging: plain `.txt` confirmed; whether ASUPs also arrive gzipped/zipped is unknown.
- Some VtV concerns (secure boot, security-officer authorization policy, SSO, secure snapshots,
  data age distribution) were not found in the ASUP during design recon; builder confirms.
- Generic parser coverage measured on two DD9900 / DD OS 8.3.1.20 samples only; other models and
  DD OS versions may vary.
