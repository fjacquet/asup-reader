# ADR-0002 — Data Domain only scope

**Status**: Accepted
**Date**: 2026-12-11
**Supersedes**: —

## Context

Dell ships many platforms (PowerStore, PowerScale, Unity) and NetApp-style systems also
produce ASUPs, each with a different format.

## Decision

Support Data Domain OS ASUPs only, and go deep on them. No platform adapter abstraction.
Out of scope: persistent history, written recommendations and verdicts, live connections
(REST/SSH), facts needing external knowledge (CVEs, end-of-life dates), scores.

## Consequences

**Positive**

- Parsers and slides can use DD-specific structure without generic indirection.

**Negative**

- Another platform means new code, not configuration.

## Alternatives considered

- **Platform-agnostic adapter layer**: rejected as speculative before a second platform exists.

## Related

- Spec section 2 (goals / non-goals)
