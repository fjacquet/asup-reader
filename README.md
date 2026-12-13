# asup-reader

[![CI](https://github.com/fjacquet/asup-reader/actions/workflows/ci.yml/badge.svg)](https://github.com/fjacquet/asup-reader/actions/workflows/ci.yml)
[![Deploy](https://github.com/fjacquet/asup-reader/actions/workflows/pages.yml/badge.svg)](https://github.com/fjacquet/asup-reader/actions/workflows/pages.yml)
[![Live demo](https://img.shields.io/badge/demo-GitHub%20Pages-blue)](https://fjacquet.github.io/asup-reader/)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6)
![Client-side only](https://img.shields.io/badge/privacy-100%25%20client--side-2e8b57)

Turns Dell Data Domain ASUP files (`Telemetry-Format: hrf`) into a customer deck (PPTX) and an
Excel workbook. Everything runs in the browser: **no network call ever carries ASUP content**.

**Try it:** <https://fjacquet.github.io/asup-reader/>. Drop one or more ASUP files, review the
dashboard, export the deck and the workbook.

## What you get

- A dashboard per system: summary, capacity, compression, availability, replication, alerts,
  and an annex with the detail tables. Sections fold and unfold, with expand/collapse all.
- A customer deck (PPTX) and an Excel workbook built from the same view model, in French, English, German or Italian.
- Reads fifer Trending `.xlsx` exports: scores, concerns, CVEs.
- Findings with a severity level. Unknown data is never shown as fact or as green.

## How it works

```
parse -> facts -> analytics -> findings   (analyzeSystem)
                                  |
                          pure views (buildViews)
                           /              \
                  web components     pptx renderer + xlsx
```

Engines are pure functions. The ASUP text is parsed and validated at the boundary (Zod), then
turned into facts, analytics and findings. One view model feeds both the web page and the deck.

## Develop

Requires Node 24.

```bash
npm ci
npm run dev            # Vite dev server
npm run typecheck
npm run lint           # Biome
npm run test:run       # Vitest once; npm run test:coverage enforces 75%
npm run build
```

CLI, without the browser:

```bash
npm run dump -- <file>
npm run deck -- <file...> [--out deck.pptx] [--xlsx out.xlsx] [--lang fr|en|de|it] [--units binary|decimal] [--customer "X"] [--no-annex] [--quiet]
```

## Settings

The settings bar offers three choices:

- Theme: auto (follows the system), light or dark.
- Language: fr, en, de or it. German and Italian are draft translations, review welcome.
- Units: binary (GiB/TiB, shown Gio/Tio in French) or decimal (GB/TB, Go/To in French).
  The fifer trend chart follows the selected units (binary by default, so it shows TiB).

Preferences are saved only in your browser (localStorage). The stored key holds just these three
choices, never ASUP content.

## Privacy

Real customer ASUPs and generated decks or workbooks are customer data. They are git-ignored
(`private/`, `*.pptx`, `*.xlsx`) and must never be committed. Tests use synthetic fixtures only.

## Docs

- Design: `docs/superpowers/specs/`
- Decisions: `docs/adr/`

## License

[MIT](LICENSE)
