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

### Task 3: Short section labels (revision 2)

**Files:**
- Modify: `src/i18n/{fr,en,de,it}/ui.json` (add `views.label.<key>` for `summary` + every `DetailKey`, 25 keys)
- Modify: `src/components/view/ViewSection.tsx`, `src/components/view/ViewSection.test.tsx`
- Modify: `src/components/Dashboard.tsx` (pass the label), `src/components/Dashboard.test.tsx`

**Interfaces:**
- Consumes: `groupOf`, `Group` (Task 1); `View.kind`.
- Produces: `ViewSection` takes an optional `heading?: string`. When given, `<h2>` shows it and `view.title` moves to a small `text-sub` subtitle line above `view.subtitle`; without it nothing changes (annex, fleet, title keep today's look). Dashboard builds `heading` as `${t('ui.nav.groups.<group>')} · ${t('ui.views.label.<kind>')}` for grouped views.

- [ ] **Step 1: Write the failing tests.** `ViewSection.test.tsx`: `with heading, h2 is the heading and the title is a subtitle` (h2 text equals heading; `view.title` present outside the h2); existing tests unchanged. `Dashboard.test.tsx`: `section headings read Group · Label` (`#s0-errors h2` text starts with the Health group title + ` · `).
- [ ] **Step 2: Run** `npx vitest run src/components` → new tests FAIL; the i18n parity test stays green only after Step 3.
- [ ] **Step 3: Add the 25 label keys** in four locales (short nouns, ≤ 24 chars, no empty value).
- [ ] **Step 4: Implement `heading` in `ViewSection` and pass it from `Dashboard`.**
- [ ] **Step 5: Run** `npx vitest run` → PASS (i18n parity included).
- [ ] **Step 6: Commit** `feat: short group-label headings on the result page`.

### Task 4: Header band and global nav (revision 2)

**Files:**
- Modify: `src/components/Dashboard.tsx`, `src/components/Dashboard.test.tsx`, `src/App.test.tsx` if a nav assertion moves
- Modify: `src/i18n/{fr,en,de,it}/ui.json` (`ui.head.{hostname,model,serial,generated}` labels)

**Interfaces:**
- Consumes: Task 3 label keys; `groupSystem` (Task 1).
- Produces: `<header id="s{i}-head">` full width of the content column, labelled meta as `<dl>` (`HOSTNAME`, `MODEL`, `SERIAL`, `DDOS`, `GENERATED`; label 10 px uppercase, value 13 px). Nav per system: hostname link, then per group a small-caps `<div>` title followed by one `<a href="#{view.id}">` per view with text `ui.views.label.<kind>`.

- [ ] **Step 1: Write the failing tests:** `header band labels its meta` (`#s0-head` contains the four labels and the serial); `nav has one link per rendered view` (count of `nav a[href^="#s0-"]` minus the head link equals count of `section[id^="s0-"]` excluding annex; every href resolves); existing nav tests still hold.
- [ ] **Step 2: Run** → FAIL.
- [ ] **Step 3: Implement** the band and the nav; the group title in the nav links to its group id as today.
- [ ] **Step 4: Run** `npx vitest run src/components src/i18n src/App.test.tsx` → PASS.
- [ ] **Step 5: Commit** `feat: labelled header band and per-view nav on the result page`.

### Task 5: Compact density (revision 2)

**Files:**
- Modify: `src/components/Dashboard.tsx` (root `text-[13px]`, gaps 3), `src/components/view/ViewSection.tsx` (card `p-3`, title `text-[15px]`), `src/components/view/Tile.tsx` (caption 10 px, value `text-lg`, padding `p-2`), `src/components/view/DataTable.tsx` (`text-xs`, `py-1`), `src/components/view/Chart.tsx` (cap width)
- Test: existing component tests; no snapshot of class names.

**Interfaces:** Consumes the DOM contract of Tasks 2-4 unchanged. Produces no new API. Constraint: `theme.test.ts` rules (no hard-coded white), print rules unchanged, text stays ≥ 10 px.

- [ ] **Step 1: Apply the type and spacing values of Revision 2** to the five files. Charts: wrapper `max-w-[560px]`, section chart grid `lg:grid-cols-2` kept.
- [ ] **Step 2: Run the full gate:** `npm run typecheck && rtk proxy npm run lint && npm run test:run` → all green.
- [ ] **Step 3: Visual check** at 1440 px, light and dark, `asup-rich.txt` and a two-system load: header band, nav with all views, a chart section and a table section; compare against the reference densities. Fix defects caused by this change only; report what was seen.
- [ ] **Step 4: Commit** `feat: compact type and spacing on the result page`.

## Before PR (from CLAUDE.md)

`npm outdated` empty and `npm audit` clean; merge with `--merge`, never squash.

## Self-review

- Spec coverage: groups + mapping (T1), header band, grouped nav, hash/print/fold (T2), empty-group rule (T1+T2), exports untouched (no task touches them), verification list (T1/T2 tests + visual step).
- Types: `Group`, `groupOf`, `groupSystem` named identically in both tasks.
- Left to the builder (spec): band styling, icons, exact translations, whether the `title` view folds into the first header (default: keep as is).
