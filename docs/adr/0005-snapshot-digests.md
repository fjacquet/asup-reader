# ADR-0005 — Snapshot digests

**Status**: Accepted
**Date**: 2026-12-14
**Supersedes**: —

## Context

History views (capacity trend, storage trend, replication lag heatmap, system history) need
readings from every ASUP of a system, and an archive can hold hundreds of files. Parsed snapshots
are large; keeping all of them in memory does not scale.

## Decision

- **Digest.** Each parsed snapshot is reduced at once to a `SnapshotDigest`: date, epoch, version,
  uptime days, capacity, compression, alert count, per-mtree size and factor, replication lag per
  context, reallocated sectors per disk and consumption points. A reading the snapshot lacks stays
  undefined, never zero.
- **One digest per local day.** The later epoch wins; an equal epoch is a duplicate.
- **One raw snapshot per serial.** Only the snapshot with the greatest epoch is kept, for the
  point-in-time views and the annex.
- **Incremental ingest.** `createIngest` takes files in bounded batches so the caller can release
  their bytes; `ingestAsups` is the one-shot wrapper.
- **History views read digests only.**

## Consequences

**Positive**

- Memory grows with the digest count (small) rather than with the raw text of every file; a
  300-file stress test checks the digest count and the heap growth.

**Negative**

- A view needing a field absent from the digest cannot be fed from older snapshots; the digest
  must be extended and the archive re-ingested.
- Two snapshots of one local day collapse to one digest.
- Known gap: `decodeInput` still decodes a whole zip at once, so a very large archive peaks in
  memory before batching begins. Streaming the archive with fflate `Unzip` is the deferred fix.

## Alternatives considered

- **Keep every raw snapshot**: rejected, memory grows with the raw size of the whole archive and
  the browser tab would run out of memory on long histories.

## Related

- ADR-0001, spec `docs/superpowers/specs/2026-12-14-resilience-health-design.md`
