import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

const css = readFileSync('src/index.css', 'utf8').replaceAll('"', "'")

// Body of the first `{...}` block that follows `header` (nested braces balanced).
function block(header: string): string {
  const start = css.indexOf(header)
  if (start < 0) return ''
  let i = css.indexOf('{', start)
  const from = i + 1
  for (let depth = 0; i < css.length; i++) {
    if (css[i] === '{') depth++
    if (css[i] === '}' && --depth === 0) return css.slice(from, i)
  }
  return ''
}

function tokens(body: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const m of body.matchAll(/--color-([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    out[m[1] as string] = (m[2] as string).toLowerCase()
  }
  return out
}

const light = tokens(block('@theme'))
const mediaBlock = block('@media (prefers-color-scheme: dark)')
const dark = tokens(block(":root:not([data-theme='light'])"))
const darkAttr = tokens(block(":root[data-theme='dark']"))

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => {
    const v = Number.parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * (c[0] as number) + 0.7152 * (c[1] as number) + 0.0722 * (c[2] as number)
}
function ratio(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

it('declares color-scheme and the same dark tokens in both dark blocks', () => {
  expect(css).toMatch(/color-scheme:\s*light dark/)
  expect(mediaBlock).toContain(":root:not([data-theme='light'])")
  expect(Object.keys(dark).length).toBeGreaterThanOrEqual(12)
  expect(dark).toEqual(darkAttr)
  expect(Object.keys(dark).sort()).toEqual(Object.keys(light).sort())
})

it('forced theme sets color-scheme for native controls', () => {
  expect(css).toMatch(/:root\[data-theme='light'\]\s*\{\s*color-scheme:\s*light;/)
  expect(css).toMatch(/:root\[data-theme='dark'\]\s*\{\s*color-scheme:\s*dark;/)
})

const pairs: [string, string][] = [
  ['text', 'card'],
  ['text', 'surface'],
  ['sub', 'card'],
  ['on-primary', 'primary'],
]
for (const [name, set] of [
  ['light', light],
  ['dark', dark],
] as const) {
  it(`${name}: text pairs reach WCAG AA 4.5`, () => {
    for (const [fg, bg] of pairs) {
      expect(ratio(set[fg] as string, set[bg] as string), `${fg}/${bg}`).toBeGreaterThanOrEqual(4.5)
    }
  })
}

it('dark: unknown is never ok and stays distinguishable', () => {
  expect(dark.unknown).not.toBe(dark.ok)
  expect(ratio(dark.unknown as string, dark.ok as string)).toBeGreaterThanOrEqual(1.3)
})

it('no hard-coded white in components or App', () => {
  const files: string[] = ['src/App.tsx']
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f)
      if (statSync(p).isDirectory()) walk(p)
      else if (/\.tsx?$/.test(f) && !/\.test\./.test(f)) files.push(p)
    }
  }
  walk('src/components')
  for (const f of files) {
    expect(readFileSync(f, 'utf8'), f).not.toMatch(/bg-white|text-white|#f{3}(?:f{3})?\b/i)
  }
})
