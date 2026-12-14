const KV = [/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/, /^\s*([^:]{1,40}):\s+(\S.*)$/]

const pairOf = (line: string): [string, string] | undefined => {
  for (const re of KV) {
    const m = re.exec(line)
    if (m) return [(m[1] ?? '').trim(), (m[2] ?? '').trim()]
  }
}

/** Key/value lines, only in runs of 2 or more; a lone `Key: value` line stays prose. */
export function splitKeyValues(lines: string[]): { pairs: [string, string][]; rest: string[] } {
  const pairs: [string, string][] = []
  const rest: string[] = []
  let run: [string, string][] = []
  let runLines: string[] = []
  const flush = () => {
    if (run.length >= 2) for (const p of run) pairs.push(p)
    else for (const l of runLines) rest.push(l)
    run = []
    runLines = []
  }
  for (const line of lines) {
    const p = pairOf(line)
    if (p) {
      run.push(p)
      runLines.push(line)
    } else {
      flush()
      rest.push(line)
    }
  }
  flush()
  return { pairs, rest }
}
