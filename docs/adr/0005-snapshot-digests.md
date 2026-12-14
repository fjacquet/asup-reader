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
- Zip input is streamed (fflate `Unzip` + `UnzipInflate`, zip64 and data descriptors supported in
  0.8.4): each entry is inflated, parsed and digested before the next is read, so a multi-GB archive
  never sits in memory. An xlsx (fifer) is recognised by its first entry and read whole.

## Alternatives considered

- **Keep every raw snapshot**: rejected, memory grows with the raw size of the whole archive and
  the browser tab would run out of memory on long histories.

## Related

- ADR-0001, spec `docs/superpowers/specs/2026-12-14-resilience-health-design.md`
