# ADR-0004 — Deck annex truncation

**Status**: Accepted
**Date**: 2026-12-11
**Supersedes**: —

## Context

The deck annex reproduces the raw ASUP sections. Some are thousands of lines long and cannot be
read on a slide; the Excel workbook can hold them in full.

## Decision

- **Fit rule.** A section fits on slides when it has at most `ANNEX.maxLines` (30) lines and no
  line longer than `ANNEX.maxCols` (160) characters, trailing blank lines ignored.
- **Preview.** A section that does not fit shows its first `ANNEX.previewLines` (5) lines plus a
  cut note (key `annex.cut`) pointing to the workbook tab.
- **Pagination.** Annex warnings are paginated over several slides, `TABLE_MAX_ROWS` (12) lines
  each; tables never overflow a slide.
- **Tab naming.** The tab of a cut section is `S<system index> <section name>`: characters
  `/ \ ? * [ ] :` become `-`, cut to 31 characters, apostrophes trimmed, made unique
  case-insensitively with a `~n` suffix.
- **Raw-lines tabs.** Those tabs hold one raw line per row in a single column. Splitting lines
  into columns is deferred.
- **Not on slides.** Hardware VPD and cloud-tier status are not shown on slides.

## Consequences

**Positive**

- Every slide stays legible; nothing is lost, as the workbook carries the full text.

**Negative**

- Raw-lines tabs are not filterable by column until column splitting lands.

## Alternatives considered

- **Shrink the font to fit**: rejected, unreadable beyond a few dozen lines.
- **Drop long sections**: rejected, loses data the customer may want.

## Related

- ADR-0001, spec section 5
