import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8')
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1] ?? '')

describe('index.html pre-paint script', () => {
  const script = inline.join('\n')
  it('reads only the prefs key and sets only data-theme', () => {
    expect(inline).toHaveLength(1)
    expect([...script.matchAll(/localStorage\.(\w+)\(([^)]*)\)/g)].map((m) => m.slice(1))).toEqual([
      ['getItem', "'asup-reader.prefs'"],
    ])
    expect([...script.matchAll(/dataset\.(\w+)\s*=/g)].map((m) => m[1])).toEqual(['theme'])
    expect(script).not.toMatch(/fetch|XMLHttpRequest|sendBeacon|WebSocket|setItem/)
  })
  it('has a self-contained favicon', () => {
    expect(html).toMatch(/<link rel="icon" href="data:image\/png;base64,/)
  })
})
