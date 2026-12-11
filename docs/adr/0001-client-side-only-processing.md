# ADR-0001 — 100 % client-side processing

**Status**: Accepted
**Date**: 2026-12-11
**Supersedes**: —

## Context

An ASUP contains serial numbers, hostnames, IP addresses, certificates and customer MTree
names. These identify the customer's infrastructure and are confidential by default; many
customers forbid uploading them to third-party services.

## Decision

Process every byte locally. The CLI makes no network calls; the future browser app has no
backend and sends no request that carries ASUP content. State is memory-only.

## Consequences

**Positive**

- Auditable: no network traffic carries customer data.
- No infrastructure, auth or data-processing agreement to operate.

**Negative**

- Parsing (~3 MB per ASUP) runs on the user's machine.
- No cross-session history, shareable links or server-side analysis.

## Alternatives considered

- **Backend with transient storage**: rejected; raises the procurement bar and the leak surface.

## Related

- vsizer ADR 0001
