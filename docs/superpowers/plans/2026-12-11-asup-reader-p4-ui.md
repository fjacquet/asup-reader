# asup-reader P4 — Browser UI Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser app where the user drops one or more ASUP files, sees a dashboard of systems,
attention points and parse warnings, and downloads the same PPTX and Excel as `npm run deck`.

**Architecture:** vsizer two-state layout (drop zone → dashboard) in React 19 + Vite + Zustand +
Tailwind 4. The UI calls the existing pure engines (`ingestAsups`, `analyzeSystem`, `buildDeck`,
`buildWorkbook`) through one shared `assembleDeckInput`, which the CLI also uses. Strings come
from the existing `createT` (new `ui.*` keys), not react-i18next.

**Tech Stack:** React 19, react-dom, Zustand 5, sonner, react-error-boundary, Vite 8,
@vitejs/plugin-react, Tailwind 4 (@tailwindcss/vite), Vitest + jsdom + Testing Library.

**Spec:** `docs/superpowers/specs/2026-12-11-asup-reader-design.md` §5.7 (UI), §5.8 (CLI parity),
ADR 0001 (client-side only). Reference app: `/Users/fjacquet/Projects/vsizer` (read its
`src/App.tsx`, `src/components/inputs/FileDropzone.tsx`, `src/hooks/useExport.ts`,
`src/store/datasetStore.ts`, `vite.config.ts`, `vitest.config.ts`, `src/test/setup.ts` for style).

## Global Constraints

- Spec §5.7 verbatim: "vsizer two-state layout: drop zone (multi-file) → dashboard listing
  systems, ASUP points per system, attention summary, parse warnings; export panel with customer
  name, language, annex toggle, "Download PPTX", "Download Excel". No drill-down."
- 100 % client-side: no `fetch`, XHR, WebSocket or beacon anywhere in `src/`. File bytes stay in
  memory (Zustand), never localStorage/sessionStorage/IndexedDB/URL.
- Same deck as the CLI: the UI builds `DeckInput` only through `assembleDeckInput` (Task 2).
- Accepted files: `.txt`, `.gz`, `.zip` (what `decodeInput` handles), case-insensitive.
- Every `ui.*` key exists in both `src/i18n/fr/ui.json` and `src/i18n/en/ui.json`; all keys are
  added in Task 3 only. UI language = the export-panel language (one state, default `fr` when
  `navigator.language` starts with `fr`, else `en`).
- Colours: Tailwind theme tokens copied from `src/engines/export/pptx/theme.ts` (`navy 1E2761`,
  `teal 02889C`, `orange E07B00`, `red C0392B`, `lightBg F5F7FC`, `grey 6B7291`). Finding colour
  comes only from `Finding.level`.
- Up-to-date packages: install latest versions; `npm outdated` empty and `npm audit` clean at the
  end of every task that touches `package.json`.
- Tests next to source (`*.test.tsx`); component tests start with `// @vitest-environment jsdom`.
- Out of scope (P5): PWA, CSP meta, CI, container, theme toggle / dark mode.
- Never read `private/`. Tests use `src/test/fixtures/asup-*.txt` only.

## Review Focus

1. Same file dropped twice, or added again later → no duplicate failed-file line, no extra point
   (store dedupes inputs by name + size; Task 3 test).
2. Only non-ASUP files dropped → stay on the drop zone, toast `ui.toast.noSystems`, failed files
   still listed when systems exist later (Task 3 + Task 7 tests).
3. Second drop from the dashboard → snapshots merge into the same system history (points count
   grows) (Task 3 test).
4. Customer name with `/`, spaces or accents → safe download file name (Task 6 test).
5. Ingest + export run with `globalThis.fetch` spied → zero calls (Task 7 test).

---

### Task 1: Web scaffolding

**Files:**
- Modify: `package.json` (deps, scripts `dev`, `build`, `preview`), `tsconfig.app.json`,
  `tsconfig.test.json`, `vitest.config.ts`
- Create: `index.html`, `vite.config.ts`, `src/main.tsx`, `src/App.tsx`, `src/index.css`,
  `src/test/setup.ts`, `src/App.test.tsx`

**Interfaces:**
- Produces: `npm run dev|build|preview`; `src/App.tsx` default export `App`; Tailwind tokens
  `--color-navy`, `--color-teal`, `--color-orange`, `--color-red`, `--color-light`,
  `--color-grey` in `src/index.css`; jsdom tests via the docblock.

- [ ] **Step 1:** `npm i react react-dom zustand sonner react-error-boundary` and
  `npm i -D vite @vitejs/plugin-react tailwindcss @tailwindcss/vite jsdom @testing-library/react @testing-library/jest-dom @testing-library/user-event @types/react @types/react-dom` (latest).
- [ ] **Step 2: Failing test** `src/App.test.tsx`: `render(<App />)` shows a heading with text
  `ASUP reader`. Run `npx vitest run src/App.test.tsx`: FAIL (no App).
- [ ] **Step 3:** `vite.config.ts` with `base: '/asup-reader/'`, plugins `react()`,
  `tailwindcss()`, same aliases as `vitest.config.ts`. `index.html` (`lang="fr"`, title
  `ASUP reader`, `#root`, `/src/main.tsx`). `main.tsx` renders `<App />` in `StrictMode`.
  Placeholder `App` renders `<h1>ASUP reader</h1>`. `tsconfig.app.json`: `jsx: react-jsx`,
  `types: ["vite/client"]`, exclude `src/**/*.test.tsx`. `tsconfig.test.json` includes
  `src/**/*.test.tsx`. `vitest.config.ts`: include `*.test.tsx`, `setupFiles: ['./src/test/setup.ts']`
  (`import '@testing-library/jest-dom/vitest'`), keep default environment `node`.
- [ ] **Step 4:** test passes; `npm run build` succeeds; `npm run typecheck`, lint, full
  `npm run test:run` green; `npm outdated` empty; `npm audit` 0.
- [ ] **Step 5: Commit** `feat(ui): vite + react + tailwind scaffolding`.

### Task 2: Shared `assembleDeckInput`

**Files:**
- Create: `src/engines/assemble.ts`, `src/engines/assemble.test.ts`
- Modify: `src/cli/deck.ts` (use it; behaviour unchanged)

**Interfaces:**
- Produces: `assembleDeckInput(result: IngestResult, opts: { customer: string; lang: Lang; annex: boolean }, now: Date): DeckInput`
  — `systems` = each history with `analyzeSystem(history, now)`, `failedFiles` copied.

- [ ] **Step 1: Failing test:** ingest `asup-rich.txt` bytes, `assembleDeckInput(r, {customer:'Acme', lang:'en', annex:false}, now)`
  → `systems.length === 1`, `systems[0].analysis.findings` equals `analyzeSystem(r.systems[0], now).findings`,
  `customer === 'Acme'`, `annex === false`, `now` same instance.
- [ ] **Step 2:** run, FAIL. **Step 3:** implement, swap the inline object in `runCli`.
- [ ] **Step 4:** full suite green (CLI tests unchanged). **Step 5: Commit** `refactor(engines): shared assembleDeckInput for CLI and UI`.

### Task 3: UI strings, `useT`, store

**Files:**
- Create: `src/i18n/fr/ui.json`, `src/i18n/en/ui.json`, `src/hooks/useT.ts`,
  `src/store/asupStore.ts`, `src/store/asupStore.test.ts`
- Modify: `src/i18n/index.ts` (register `ui` domain)

**Interfaces:**
- Consumes: `ingestAsups`, `assembleDeckInput` (Task 2).
- Produces:
  - `useT(): Translate` — `createT(useAsupStore(s => s.lang))`, memoised on lang.
  - `useAsupStore` (Zustand) state: `inputs: { name: string; bytes: Uint8Array }[]`,
    `result: IngestResult | null`, `deck: DeckInput | null`, `customer: string`, `lang: Lang`,
    `annex: boolean` (default `true`, as CLI); actions `addFiles(inputs): IngestResult`,
    `setCustomer(s)`, `setLang(l)`, `setAnnex(b)`, `reset()`.
  - `addFiles` appends inputs not already present (same name and byte length), re-runs
    `ingestAsups` over all inputs, sets `result`, and sets `deck = assembleDeckInput(result, {customer, lang, annex}, new Date())`
    (or `null` when `result.systems` is empty). `setCustomer/setLang/setAnnex` update `deck` too.
    `reset()` clears inputs, result, deck, customer.
  - Keys (fr / en), all under `ui`:
    `appTitle` ASUP reader / ASUP reader;
    `drop.title` Déposez vos fichiers ASUP / Drop your ASUP files;
    `drop.hint` .txt, .gz ou .zip — plusieurs fichiers = plusieurs points dans le temps / .txt, .gz or .zip — several files = several points in time;
    `drop.browse` Parcourir / Browse; `drop.addMore` Ajouter des ASUP / Add ASUPs;
    `drop.busy` Analyse en cours… / Analysing…;
    `drop.privacy` Traitement 100 % local : aucun fichier ne quitte votre navigateur. / 100% local processing: no file leaves your browser.;
    `systems.title` Systèmes / Systems; `systems.col.hostname|model|ddos|serial|points|period|red|orange`
    Nom d'hôte|Modèle|DD OS|Série|Points ASUP|Période|Rouge|Orange / Hostname|Model|DD OS|Serial|ASUP points|Period|Red|Orange;
    `attention.title` Points d'attention / Attention points; `attention.none` Aucun point d'attention / No attention points;
    `attention.col.system|level|rule|subject|value` Système|Niveau|Règle|Sujet|Valeur / System|Level|Rule|Subject|Value;
    `warnings.title` Avertissements d'analyse / Parse warnings; `warnings.none` Aucun avertissement / No warnings;
    `warnings.parse` {{host}} : {{count}} avertissement(s) / {{host}}: {{count}} warning(s);
    `failedReason.not-asup|no-identity|unreadable` pas un ASUP|identité introuvable|illisible / not an ASUP|no identity|unreadable;
    `export.title` Export / Export; `export.customer` Client / Customer; `export.lang` Langue / Language;
    `export.annex` Inclure l'annexe brute / Include raw annex; `export.pptx` Télécharger PPTX / Download PPTX;
    `export.xlsx` Télécharger Excel / Download Excel; `export.busy` Génération… / Generating…;
    `reset` Recommencer / Start over; `toast.noSystems` Aucun ASUP Data Domain reconnu / No Data Domain ASUP recognised;
    `toast.failed` {{count}} fichier(s) ignoré(s) / {{count}} file(s) skipped; `error.title` Erreur / Error.

- [ ] **Step 1: Failing tests** (`asupStore.test.ts`, node env, reset store in `beforeEach`):
  (a) `addFiles([rich])` → `deck.systems.length === 1`; (b) `addFiles([rich])` twice → one
  input, `result.systems[0].snapshots.length === 1`, no failed files; (c) `addFiles([{name:'x.txt', bytes: strToU8('hello')}])`
  → `deck === null`, `result.failedFiles[0].reason === 'not-asup'`; (d) `addFiles([minimal])` then
  `addFiles([rich])` → both inputs kept, `result` from both; (e) `setLang('en')` → `deck.lang === 'en'`;
  (f) `reset()` → `inputs.length === 0`, `deck === null`. The existing i18n parity test covers the
  new `ui.json` (extend it if it lists domains explicitly).
- [ ] **Step 2:** FAIL. **Step 3:** implement. **Step 4:** suite green.
- [ ] **Step 5: Commit** `feat(ui): ui strings, useT and memory-only store`.

### Task 4: Drop zone

**Files:** Create `src/components/DropZone.tsx`, `src/components/DropZone.test.tsx`

**Interfaces:**
- Consumes: `useT`.
- Produces: `DropZone({ onFiles, busy, variant }: { onFiles(files: File[]): void; busy: boolean; variant: 'hero' | 'compact' })`
  — drag-and-drop + hidden `<input type="file" multiple accept=".txt,.gz,.zip">` behind a
  `ui.drop.browse` button; filters by extension; empty selection is a no-op; disabled while
  `busy` (shows `ui.drop.busy`). Hero variant shows `ui.drop.title`, `ui.drop.hint`,
  `ui.drop.privacy`; compact shows `ui.drop.addMore`.

- [ ] **Step 1: Failing tests:** user-event `upload` of `a.txt`, `b.GZ`, `c.pdf` → `onFiles`
  called once with 2 files; upload of only `c.pdf` → not called; `busy` → input disabled;
  hero renders the privacy line.
- [ ] **Step 2–4:** FAIL, implement (mirror vsizer `FileDropzone.tsx`), PASS.
- [ ] **Step 5: Commit** `feat(ui): multi-file drop zone`.

### Task 5: Dashboard panels

**Files:** Create `src/components/SystemTable.tsx`, `AttentionSummary.tsx`, `ParseWarnings.tsx`,
and one `*.test.tsx` each.

**Interfaces:**
- Consumes: `DeckInput`, `FailedFile`, `useT`.
- Produces:
  - `SystemTable({ deck }: { deck: DeckInput })`: one row per system: hostname, model, DD OS,
    serial, snapshots count, period `YYYY-MM-DD → YYYY-MM-DD` (local dates of first/last
    `generatedEpoch`), red and orange finding counts.
  - `AttentionSummary({ deck })`: all findings of all systems, red first then orange, columns
    system (hostname), level (coloured badge from `level`), rule (`t(\`rules.${ruleId}.label\`)`),
    subject, value. `ui.attention.none` when empty. No cap (scrollable container).
  - `ParseWarnings({ deck })`: one line per failed file (`file` + `t(\`ui.failedReason.${reason}\`)`)
    and one `ui.warnings.parse` line per system whose `history.latest.warnings` is non-empty;
    `ui.warnings.none` otherwise.

- [ ] **Step 1: Failing tests** with `assembleDeckInput(ingestAsups([rich]), …)`: SystemTable
  shows the rich fixture hostname and `1` point; AttentionSummary first row level is `red` when
  any red exists, and row count equals total findings; ParseWarnings lists a failed file reason
  and shows `ui.warnings.none` text for a clean deck with no failures.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `feat(ui): systems, attention and warnings panels`.

### Task 6: Export panel and downloads

**Files:** Create `src/utils/download.ts` (+ test), `src/hooks/useExport.ts`,
`src/components/ExportPanel.tsx` (+ test)

**Interfaces:**
- Consumes: store (`deck`, `customer`, `lang`, `annex`, setters), `buildDeck`, `buildWorkbook`, `createT`.
- Produces:
  - `exportFileName(customer: string, now: Date, ext: 'pptx' | 'xlsx'): string` —
    `asup_<slug>_<YYYY-MM-DD local>.<ext>`; slug = customer NFD-stripped of accents,
    non `[A-Za-z0-9_-]` → `_`, max 40 chars, `deck` when empty.
  - `triggerDownload(data: ArrayBuffer | Uint8Array, fileName: string, mime: string): void`
    (Blob + object URL + anchor click + deferred revoke, as vsizer).
  - `useExport(): { busy: boolean; exportPptx(): Promise<void>; exportXlsx(): void }` — builds
    from store `deck` with `createT(deck.lang)`; errors → `toast.error(t('ui.error.title'), { description })`.
  - `ExportPanel()`: customer text input, lang select (`fr`/`en`), annex checkbox, two buttons
    disabled when `deck === null` or `busy`.

- [ ] **Step 1: Failing tests:** `exportFileName('Acme / Société', new Date(2026, 11, 11), 'pptx') === 'asup_Acme___Societe_2026-12-11.pptx'`;
  `exportFileName('', …, 'xlsx')` ends `asup_deck_2026-12-11.xlsx`; ExportPanel with a store deck:
  typing a customer updates `deck.customer`; clicking Download PPTX calls a mocked
  `triggerDownload` (vi.mock) with a name ending `.pptx` and a non-empty buffer.
- [ ] **Step 2–4:** FAIL, implement, PASS.
- [ ] **Step 5: Commit** `feat(ui): export panel with PPTX and Excel downloads`.

### Task 7: App composition

**Files:** Modify `src/App.tsx`, `src/App.test.tsx`; create `src/hooks/useIngest.ts`,
`src/components/Dashboard.tsx`

**Interfaces:**
- Consumes: Tasks 3–6.
- Produces: `useIngest(): { busy: boolean; ingest(files: File[]): Promise<void> }` — reads
  `file.arrayBuffer()`, calls `addFiles`; toasts `ui.toast.noSystems` when the result has no
  system, `ui.toast.failed` with count when failed files exist; unexpected errors → toast
  `ui.error.title`. `App`: `ErrorBoundary` + `Toaster`; no deck → hero `DropZone`; deck →
  header (`ui.appTitle`, compact `DropZone`, `ui.reset` button) and `Dashboard`
  (SystemTable, AttentionSummary, ParseWarnings, ExportPanel). `<html lang>` follows store lang.

- [ ] **Step 1: Failing tests** (`App.test.tsx`, jsdom): upload rich fixture as a `File` → hostname
  visible and Download PPTX enabled; upload a non-ASUP file → hero still shown; reset → hero
  shown; with `vi.spyOn(globalThis, 'fetch')`, upload + click both downloads (triggerDownload
  mocked) → `fetch` not called; a source scan test: no file under `src/` (excluding tests)
  contains `fetch(`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `localStorage`, `sessionStorage`, `indexedDB`.
- [ ] **Step 2–4:** FAIL, implement, PASS. `npm run build` succeeds; `npm run dev` loads and a
  manual drop of `src/test/fixtures/asup-rich.txt` produces both downloads.
- [ ] **Step 5:** typecheck, lint, coverage gate, `npm outdated`, `npm audit` green.
- [ ] **Step 6: Commit** `feat(ui): two-state app with dashboard and export`.

## Execution waves

`[T1, T2] → [T3] → [T4, T5, T6] → [T7]`. Parallel tasks touch disjoint files; only T1 and T3
edit shared config / i18n.
