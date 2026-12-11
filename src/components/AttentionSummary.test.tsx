// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { assembleDeckInput } from '@engines/assemble'
import { ingestAsups } from '@engines/ingest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useAsupStore } from '@/store/asupStore'
import { AttentionSummary } from './AttentionSummary'

beforeEach(() => useAsupStore.getState().setLang('en'))
afterEach(() => {
  cleanup()
  useAsupStore.getState().reset()
})

const deck = () => {
  const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
  return assembleDeckInput(
    ingestAsups([{ name: 'asup-rich.txt', bytes }]),
    { customer: 'Acme', lang: 'en', annex: false },
    new Date('2026-12-11T12:00:00'),
  )
}

it('lists every finding, red first, with translated level', () => {
  const d = deck()
  const base = {
    ruleId: 'x',
    category: 'security',
    focus: 'f',
    subject: 's',
    value: 'v',
    source: '',
  } as const
  const sys = d.systems[0]
  if (!sys) throw new Error('no system')
  sys.analysis.findings = [
    { ...base, level: 'orange' },
    { ...base, level: 'red' },
  ]
  render(<AttentionSummary deck={d} />)
  const rows = screen.getAllByRole('row').slice(1)
  expect(rows).toHaveLength(2)
  expect(rows[0]?.querySelector('[data-level]')?.getAttribute('data-level')).toBe('red')
  expect(rows[0]).toHaveTextContent('Critical')
  expect(rows[1]).toHaveTextContent('Warning')
  expect(screen.queryByText('red')).toBeNull()
})

it('has one row per fixture finding', () => {
  const d = deck()
  const all = d.systems.flatMap((s) => s.analysis.findings)
  render(<AttentionSummary deck={d} />)
  expect(screen.queryAllByRole('row').length - 1).toBe(all.length)
})

it('shows the empty message', () => {
  const d = deck()
  for (const s of d.systems) s.analysis.findings = []
  render(<AttentionSummary deck={d} />)
  expect(screen.getByText('No attention points')).toBeInTheDocument()
})

it('renders its section heading', () => {
  render(<AttentionSummary deck={deck()} />)
  expect(screen.getByRole('heading', { name: 'Attention points' })).toBeInTheDocument()
})
