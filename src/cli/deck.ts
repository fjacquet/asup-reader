import { realpathSync } from 'node:fs'
import { readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { assembleDeckInput } from '@engines/assemble'
import { buildDeck } from '@engines/export/pptx/build'
import { buildWorkbook } from '@engines/export/xlsx/build'
import { countSystems, ingestAsups } from '@engines/ingest'
import { createT } from '@/i18n'
import { LANGS, type Lang, UNITS, type Units } from '@/types/deck'

const USAGE = `usage: asup-deck <file...> [--out deck.pptx] [--xlsx out.xlsx] [--lang ${LANGS.join('|')}] [--units ${UNITS.join('|')}] [--customer "X"] [--no-annex] [--quiet]\n`

export async function runCli(argv: string[]): Promise<number> {
  const files: string[] = []
  let out: string | undefined
  let xlsx: string | undefined
  let lang = 'fr'
  let units = 'binary'
  let customer = ''
  let annex = true
  let quiet = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string
    if (a === '--out') out = argv[++i] ?? ''
    else if (a === '--xlsx') xlsx = argv[++i] ?? ''
    else if (a === '--lang') lang = argv[++i] ?? ''
    else if (a === '--units') units = argv[++i] ?? ''
    else if (a === '--customer') customer = argv[++i] ?? ''
    else if (a === '--no-annex') annex = false
    else if (a === '--quiet') quiet = true
    else if (!a.startsWith('-')) files.push(a)
    else {
      process.stderr.write(`unknown option: ${a}\n${USAGE}`)
      return 2
    }
  }
  const first = files[0]
  if (first !== undefined && out === undefined) {
    out = join(dirname(first), `${basename(first, extname(first))}_deck.pptx`)
  }
  // Outputs must be new files, never an input (it would be overwritten).
  // Parent dir is resolved through symlinks; APFS on macOS is case-insensitive by default.
  const canon = (p: string) => {
    let dirPath = dirname(resolve(p))
    try {
      dirPath = realpathSync(dirPath)
    } catch {}
    const full = join(dirPath, basename(p))
    return process.platform === 'darwin' ? full.toLowerCase() : full
  }
  const clobbers = (p: string | undefined) =>
    p !== undefined && files.some((f) => canon(f) === canon(p))
  if (
    first === undefined ||
    !out?.endsWith('.pptx') ||
    (xlsx !== undefined && !xlsx.endsWith('.xlsx')) ||
    !(LANGS as readonly string[]).includes(lang) ||
    !(UNITS as readonly string[]).includes(units)
  ) {
    process.stderr.write(USAGE)
    return 2
  }
  for (const p of [out, xlsx]) {
    if (clobbers(p)) {
      process.stderr.write(`output would overwrite input: ${p}\n`)
      return 2
    }
  }
  try {
    const unreadable: string[] = []
    const inputs = (
      await Promise.all(
        files.map(async (f) => {
          try {
            return { name: basename(f), bytes: new Uint8Array(await readFile(f)) }
          } catch {
            unreadable.push(f)
            return undefined
          }
        }),
      )
    ).filter((i) => i !== undefined)
    const result = ingestAsups(inputs)
    if (!quiet) {
      for (const f of unreadable) process.stderr.write(`skipped ${f}: unreadable\n`)
      for (const f of result.failedFiles) process.stderr.write(`skipped ${f.file}: ${f.reason}\n`)
    }
    if (countSystems(result) === 0) return 1
    const now = new Date()
    const input = assembleDeckInput(
      result,
      { customer, lang: lang as Lang, annex, units: units as Units },
      now,
    )
    const t = createT(input.lang)
    await writeFile(out, new Uint8Array(await buildDeck(input, t)))
    if (!quiet) process.stdout.write(`${out}\n`)
    if (xlsx) {
      await writeFile(xlsx, buildWorkbook(input, t))
      if (!quiet) process.stdout.write(`${xlsx}\n`)
    }
    return 0
  } catch (err) {
    process.stderr.write(`error: ${err instanceof Error ? err.message : String(err)}\n`)
    return 1
  }
}

if (process.argv[1]?.endsWith('deck.ts')) {
  runCli(process.argv.slice(2)).then((code) => process.exit(code))
}
