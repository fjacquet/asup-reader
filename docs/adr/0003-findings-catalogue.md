# ADR-0003 — Findings catalogue

**Status**: Accepted
**Date**: 2026-12-11
**Supersedes**: —

## Context

P2 turns parsed ASUP tables into facts and flags items worth a customer conversation. Dell's
VtV Trending report is prior art for the checks; it is a reference only and is never read.

## Decision

- **Facts vs judgement.** `src/engines/facts/*` extract values only, with no levels. Judgement
  lives in `src/engines/findings`, with every threshold in `THRESHOLDS` in `rules.ts`.
- **Pipeline.** parse → facts → analytics (capacity series, projection, compression trend) →
  findings, joined by `analyzeSystem(history, now)`.
- **No scores.** A finding has a level (`orange` or `red`), a subject and a value. Nothing is
  aggregated into a grade.
- **Clock.** Dates are compared in local time against an injected `now`; engines never call
  `Date.now()`.
- **`reduction.mtree`** uses `comp7d.preCompGiB > 0` to decide whether an MTree has data to judge.
- **`retentionLock`** evaluates only MTrees that carry retention info.
- **Not covered** (no ASUP source found): default route on a slower port, DDBoost client
  encryption, FIPS, syslog forwarding, secure boot, SSO beyond the OIDC flag.

## Consequences

**Positive**

- Thresholds can be tuned in one table; extractors stay testable without judgement.

**Negative**

- Fixed thresholds fit no site perfectly; the not-covered checks stay invisible to the tool.

## Alternatives considered

- **Weighted score per system**: rejected, hides the reason behind a number.
- **Reading VtV xlsx**: rejected, see spec section 5.4.

## Related

- ADR-0002, spec section 5.4
