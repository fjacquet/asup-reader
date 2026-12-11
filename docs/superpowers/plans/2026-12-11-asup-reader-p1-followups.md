# P1 follow-ups (deferred review findings)

Carried into P2+. Source: per-task and final reviews of feat/p1-foundation.

- Task 1: minor (deferred): tsconfig.app.json add `"types": []` (keep DOM: engines run in browser, TextDecoder); biome `preset` key check; placeholder index.ts comment.
- Task 5: minor (deferred): double "unreadable: unreadable:" wrap on nested failure; skip __MACOSX/ and ._* entries (user is on macOS — likely real); no decompression size cap (add shortcut: comment); xlsx→[] must be not-asup in T6 (already in T6 tests).
- Task 2: minor (deferred): forEach swap readability (genericTable.ts:107); header-less table → empty column names; single-space phrase merge; no test for overhang / 3-line header.
- Task 3: minor (deferred): splitSections.ts:88 terse ternary push expression; forEach closure mutating `current`; single-column table header could read as subsection title (by spec rule).
- Task 4: minor (deferred): Telemetry-Type case-sensitive compare; `reason` not readonly; trivial `opt` helper; perf test wall-clock bound may flake on CI.
- Task 6: minor (deferred): no test for malformed .txt → no-identity via ingest; test uses `as SystemHistory` cast.
- Task 7: minor (deferred): --json without value silently ignored; unknown flags ignored; one unreadable path (ENOENT) aborts all via Promise.all; no --quiet / mixed-batch test.
- Ruling: fix wave = I1, I2, I3, M1, M4 (switch to alias imports per vsizer convention), M5, M6. M2/M3 deferred to P2 (need real-data evidence per section) — cost if wrong: wrong cells in generic annex until P2.
- Final fix wave 9b09981: all 7 addressed (re-review). Deferred: dead @types/* alias entries in tsconfigs/vitest; unreadable path exit 0 under --quiet; M2 overhang split, M3 all-dash row (P2).
