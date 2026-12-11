import { readFile, writeFile } from 'node:fs/promises'
import { basename, resolve } from 'node:path'
import { analyzeSystem } from '@engines/analyze'
import { ingestAsups } from '@engines/ingest'

export async function runCli(argv: string[]): Promise<number> {
  const files: string[] = []
  let json: string | undefined
  let jsonFlag = false
  let quiet = false
  let findings = false
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i] as string
    if (a === '--json') {
      jsonFlag = true
      json = argv[++i]
    } else if (a === '--quiet') quiet = true
    else if (a === '--findings') findings = true
    else if (!a.startsWith('-')) files.push(a)
  }
  // --json must name a new .json file, never swallow an input (it would be overwritten).
  const badJson =
    jsonFlag &&
    (json === undefined ||
      !json.endsWith('.json') ||
      files.some((f) => resolve(f) === resolve(json as string)))
  if (files.length === 0 || badJson) {
    process.stderr.write('usage: asup-dump <file...> [--json out.json] [--quiet] [--findings]\n')
    return 2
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
    const now = new Date()
    const analyses = findings || json ? result.systems.map((s) => analyzeSystem(s, now)) : []
    for (const [i, s] of result.systems.entries()) {
      const { identity: id, sections, warnings } = s.latest
      const tables = sections.reduce(
        (n, sec) => n + sec.subsections.reduce((m, sub) => m + sub.tables.length, 0),
        0,
      )
      process.stdout.write(
        `${s.serial}  ${id.hostname}  ${id.model}  DD OS ${id.ddosVersion}  snapshots=${s.snapshots.length}  sections=${sections.length}  tables=${tables}  warnings=${warnings.length}\n`,
      )
      const a = analyses[i]
      if (findings && a) {
        for (const f of a.findings)
          process.stdout.write(
            `  [${f.level}] ${f.category}/${f.focus} ${f.ruleId} ${f.subject} ${f.value}\n`,
          )
        const p = a.projection
        if (p)
          process.stdout.write(
            `  projection: full ${p.dateFull ?? 'n/a'} (${p.points} points, ${p.slopeGiBPerDay} GiB/day)\n`,
          )
      }
    }
    if (json) await writeFile(json, JSON.stringify({ ...result, analyses }, null, 2))
    return result.systems.length > 0 ? 0 : 1
  } catch (err) {
    process.stderr.write(`error: ${err instanceof Error ? err.message : String(err)}\n`)
    return 1
  }
}

// Node passes [node, script, ...args]; strip the first two.
if (process.argv[1]?.endsWith('dump.ts')) {
  runCli(process.argv.slice(2)).then((code) => process.exit(code))
}
