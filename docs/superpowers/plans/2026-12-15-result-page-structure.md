# Result page structure Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Group each system's views on the result page under 6 foldable groups, with a header band and a grouped nav.

**Architecture:** A pure engine module maps every `DetailKey` to a group and splits a system's `View[]` into groups. `Dashboard.tsx` renders header band, group `<details>` and nav links from that split. `buildViews`, PPTX, XLSX and CLI are untouched.

**Tech Stack:** TypeScript strict, React, Vitest + Testing Library (jsdom), Biome, i18next JSON (fr/en/de/it).

**Spec:** `docs/superpowers/specs/2026-12-15-result-page-structure-design.md`

## Global Constraints

- View ids stay `s{n}-{key}`; `buildViews` output and slide order unchanged.
- Strict TS + `noUncheckedIndexedAccess`, `import type`, no enums. Biome: single quotes, no semicolons, 2 spaces, 100 cols.
- Tests next to source as `*.test.ts(x)`; synthetic fixtures only (`src/test/fixtures`), never `private/`.
- Aliases: `@/*`, `@engines/*`; never `@types/*`.
- i18n: every new key in fr, en, de, it (`src/i18n/index.test.ts` enforces equal keys).
- Coverage gate 75%.
- Commits: message in a scratchpad file, `git commit -F <file>`, ending with `Co-Authored-By: Claude Sonnet 5.5 <noreply@anthropic.com>`. Stage explicit paths only.

## Review Focus

- Fifer system (24 detail keys incl. `fifer`, `concerns`, `cve`): every key has a group, none dropped. Test in Task 1.
- Two systems, index 1 vs 10: `s1-` prefix must not capture `s10-` views. Test in Task 1.
- System with few views (`asup-minimal.txt`): empty groups not rendered, no nav link to a missing id. Test in Task 2.
- Hash jump to a section inside a folded group opens group and section. Test in Task 2.
- Collapse all / Expand all / print still act on every `details`, groups included. Existing tests, adjusted in Task 2.

---

### Task 1: Group mapping and split (engine)

**Files:**
- Create: `src/engines/views/groups.ts`
- Test: `src/engines/views/groups.test.ts`

**Interfaces:**
- Consumes: `DETAIL_KEYS`, `FIFER_KEYS`, `DetailKey` from `./keys`; `View` from `./types`.
- Produces:
  - `const GROUPS = ['overview', 'health', 'capacity', 'workloads', 'security', 'hardware'] as const`
  - `type Group = (typeof GROUPS)[number]`
  - `const groupOf: Record<DetailKey, Group>` with the spec mapping: overview = identity, value, attention, fifer; health = errors, diskPerf, history, replication, replicationDetail, concerns; capacity = capacityNow, capacityTrend, storageTrend, mtree, fileAge; workloads = perf; security = security, cyber, immutability, protection, cve; hardware = hardware, enclosure, networkTopology.
  - `function groupSystem(views: View[], sysIndex: number): { group: Group; views: View[] }[]`: keeps views whose `id` starts with `s${sysIndex}-` and whose `kind` is `summary` (→ overview) or a `DetailKey`; excludes `annex`; result follows `GROUPS` order, drops empty groups, keeps input order inside a group.

- [ ] **Step 1: Write the failing tests** in `groups.test.ts`:
  - `every detail and fifer key has a group`: `[...DETAIL_KEYS, ...FIFER_KEYS].every((k) => GROUPS.includes(groupOf[k]))`.
  - `groups follow GROUPS order and drop empty ones`: views `[{id:'s0-summary',kind:'summary'}, {id:'s0-hardware',kind:'hardware'}, {id:'s0-errors',kind:'errors'}]` (minimal `View` objects via a `v(id, kind)` helper with empty arrays) → groups `['overview','health','hardware']`; overview holds `s0-summary`.
  - `ignores annex, title, fleet and other systems`: ids `s0-annex-1` (kind `annex`), `fleet` (kind `fleet`), `s1-errors`, `s10-errors` with `sysIndex` 1 → only `s1-errors`.
  - `keeps input order inside a group`: `s0-mtree`, `s0-capacityNow` → capacity views `['s0-mtree','s0-capacityNow']`.

- [ ] **Step 2: Run** `npx vitest run src/engines/views/groups.test.ts` → FAIL (module missing).

- [ ] **Step 3: Implement** `groups.ts` as specified above. `groupOf` typed `Record<DetailKey, Group>` so a new key breaks typecheck until placed.

- [ ] **Step 4: Run** the test again → PASS. Run `npm run typecheck`.

- [ ] **Step 5: Commit** `feat: map detail views to result page groups` (stage `groups.ts`, `groups.test.ts`).

---

### Task 2: Grouped Dashboard (header band, group folds, nav, i18n)

**Files:**
- Modify: `src/components/Dashboard.tsx`
- Modify: `src/components/Dashboard.test.tsx`
- Modify: `src/i18n/{fr,en,de,it}/ui.json` (add `nav.groups.{overview,health,capacity,workloads,security,hardware}`)

**Interfaces:**
- Consumes: `groupSystem`, `Group`, `GROUPS` from `@engines/views/groups`; `deck.systems[i].history.latest.identity` (`hostname`, `model`, `serial`, `ddosVersion`, `generatedOn`).
- Produces: DOM contract the tests rely on: group wrapper `<div id="s{i}-g-{group}">` containing one direct `<details>` whose summary is the group title (`t('ui.nav.groups.<group>')`); header band `<header id="s{i}-head">` per system with hostname, `model · serial · DDOS {ddosVersion} · {generatedOn}`; nav per system: hostname link to `#s{i}-head` followed by one link per rendered group to `#s{i}-g-{group}`.

- [ ] **Step 1: Write the failing tests** in `Dashboard.test.tsx` (rich fixture, `en`):
  - `groups views under foldable groups`: `#s0-g-overview > details` exists and contains `#s0-summary`; `#s0-g-health`, `#s0-g-capacity`, `#s0-g-hardware` exist; the 22 `section[id^="s0-"]` count test stays and still passes.
  - `header band shows the identity`: `#s0-head` text contains the hostname and `DDOS`.
  - `nav lists one link per rendered group`: for every `a[href^="#s0-g-"]` in the nav the target exists, and the count equals `[...container.querySelectorAll('[id^="s0-g-"]')].length`.
  - `minimal system renders no empty group`: add `asup-minimal.txt` as second system; every `[id^="s1-g-"]` has at least one `section` and every `s1-g-` nav href resolves.
  - `hash into a folded group opens group and section`: Collapse all; set hash `#s0-errors`, dispatch `hashchange`; expect `#s0-g-health > details` open and `#s0-errors > details` open.
  - Existing tests (`collapse all`, `print`, `nav links point to existing sections`) must pass unchanged.

- [ ] **Step 2: Run** `npx vitest run src/components/Dashboard.test.tsx` → new tests FAIL.

- [ ] **Step 3: Add i18n keys** `nav.groups.*` in the four `ui.json`. EN: Overview, Health, Capacity, Workloads, Security and protection, Hardware. FR/DE/IT: natural translations, no empty string.

- [ ] **Step 4: Implement in `Dashboard.tsx`:**
  - Render order: views with kind `title`, `fleet`, `fleetAttention` first (as today, `ViewSection`); then per system a `<header id="s{i}-head">` and its `groupSystem(views, i)` groups; then `annex` views last.
  - Group = `<div id=… className="…"><details open><summary>{group title}</summary>{ViewSection…}</details></div>`; style like the existing section cards (heading in `text-primary`, stacked with `gap-6`), no new CSS file.
  - Nav: replace the single hostname link with the hostname link plus its group links; keep the fleet link and expand/collapse buttons.
  - `reveal` handler: after finding the target, open every ancestor `details` (`el.closest('details')` chain via `parentElement.closest`), plus the target's own `:scope > details`.
  - `foldAll` and `beforeprint` unchanged (they already hit every `details`).

- [ ] **Step 5: Run** `npx vitest run src/components/Dashboard.test.tsx` → PASS.

- [ ] **Step 6: Full gate:** `npm run typecheck && npm run lint && npm run test:run` → all green.

- [ ] **Step 7: Visual check:** start the dev server, load `src/test/fixtures/asup-rich.txt`, screenshot the result page (light and dark); confirm header band, six groups, nav links jump and unfold. Report what was seen; fix only layout defects caused by this change.

- [ ] **Step 8: Commit** `feat: group the result page by theme with header band and grouped nav` (stage the changed paths explicitly).

---

## Before PR (from CLAUDE.md)

`npm outdated` empty and `npm audit` clean; merge with `--merge`, never squash.

## Self-review

- Spec coverage: groups + mapping (T1), header band, grouped nav, hash/print/fold (T2), empty-group rule (T1+T2), exports untouched (no task touches them), verification list (T1/T2 tests + visual step).
- Types: `Group`, `groupOf`, `groupSystem` named identically in both tasks.
- Left to the builder (spec): band styling, icons, exact translations, whether the `title` view folds into the first header (default: keep as is).
