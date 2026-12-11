# P2 follow-ups (deferred review minors)

- lookup: `key in out` matches prototype keys (use `Object.hasOwn`); parseRegistry last-wins vs parseKeyValues first-wins.
- capacity: license regex drops rows with non-numeric capacity (`n/a`, `-`).
- hardware: disk row with blank Part Number shifts firmware/serial/type; `n/a` temperature drops reallocated count; routes IPv4-only and require 5 tokens; port regex requires a MAC.
- security: no multi-CTX replication test; `toIso` single-digit day / unknown month / CA certificate untested.
- mtrees: comment why both snapshot subsection titles are read; dead `?? ''`; no `retentionLockEnabled: true` test.
- health: NVRAM `Errors` assumed in cell 1; missing column silently yields `''`.
- analytics: cleaning-dip test only checks finiteness; no "threshold already exceeded" test; slope may be `-0`.
- findings: `add()` silently drops unknown ruleId (guarded by source-scan test only); network.drops value shows `(0%)` for tiny ratios when firing on errors.
- analyze: `extractFacts(latest)` computed twice; dump.test fixture path cwd-relative.
