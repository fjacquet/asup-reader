// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { assembleDeckInput } from '@engines/assemble'
import { ingestAsups } from '@engines/ingest'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { AttentionSummary } from './AttentionSummary'

const deck = () => {
  const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
  return assembleDeckInput(
    ingestAsups([{ name: 'asup-rich.txt', bytes }]),
    { customer: 'Acme', lang: 'en', annex: false },
    new Date('2026-12-11T12:00:00'),
  )
}

it('lists every finding, red first', () => {
  const d = deck()
  const all = d.systems.flatMap((s) => s.analysis.findings)
  render(<AttentionSummary deck={d} />)
  const rows = screen.getAllByRole('row').slice(1)
  expect(rows).toHaveLength(all.length)
  if (all.some((f) => f.level === 'red'))
    expect(rows[0]?.querySelector('[data-level]')?.getAttribute('data-level')).toBe('red')
})

it('shows the empty message', () => {
  const d = deck()
  for (const s of d.systems) s.analysis.findings = []
  render(<AttentionSummary deck={d} />)
  expect(screen.getByText('No attention points')).toBeInTheDocument()
})
