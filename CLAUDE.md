# asup-reader

Turns Dell Data Domain ASUP files (`Telemetry-Format: hrf`) into a customer deck (PPTX) and an
Excel workbook. 100% client-side: no network call ever carries ASUP content. Modeled on vsizer.

Pipeline: parse → facts → analytics → findings (`analyzeSystem` in `src/engines/analyze.ts`).

## Commands

- `npm run typecheck` — tsc on app, test and node configs
- `npm run lint` / `npm run lint:fix` — Biome
- `npm run test:run` — Vitest once; `npm test` watch; `npm run test:coverage` (gate 75%)
- `npm run dump -- <file>` — CLI (`src/cli/dump.ts`)
- `npm run deck -- <file...> [--out x.pptx] [--xlsx x.xlsx] [--lang fr|en|de|it] [--units binary|decimal]` — PPTX/Excel CLI (`src/cli/deck.ts`)

## Dependencies

Up-to-date packages only. Before every PR: `npm outdated` must be empty (bump everything, then
typecheck + lint + tests) and `npm audit` clean.

## Private data rule

`private/` holds real customer ASUPs. It is git-ignored: never read it into docs, never commit,
never stage with `git add .` or `-A` (stage explicit paths). Tests use synthetic fixtures only.

## Pointers

- Spec: `docs/superpowers/specs/2026-12-11-asup-reader-design.md`
- Plans: `docs/superpowers/plans/`
- Decisions: `docs/adr/`

## Conventions

Strict TS + `noUncheckedIndexedAccess`, `import type`, no enums/namespaces. Biome: single
quotes, no semicolons, 2 spaces, 100 cols. Tests next to source as `*.test.ts`. Path aliases
`@/*`, `@engines/*`, `@utils/*` (sub-path always; use `@/types/...`, since `@types/*` collides with TS). Engines are pure; Zod at the parse
boundary.
