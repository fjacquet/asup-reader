// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { assembleDeckInput } from '@engines/assemble'
import { ingestAsups } from '@engines/ingest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useAsupStore } from '@/store/asupStore'
import { SystemTable } from './SystemTable'

beforeEach(() => useAsupStore.getState().setLang('en'))
afterEach(() => {
  cleanup()
  useAsupStore.getState().reset()
})

it('shows hostname and snapshot count', () => {
  const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
  const deck = assembleDeckInput(
    ingestAsups([{ name: 'asup-rich.txt', bytes }]),
    { customer: 'Acme', lang: 'en', annex: false },
    new Date('2026-12-11T12:00:00'),
  )
  render(<SystemTable deck={deck} />)
  const host = deck.systems[0]?.history.latest.identity.hostname ?? ''
  expect(screen.getByText(host)).toBeInTheDocument()
  const cells = screen.getAllByRole('cell')
  const fs = deck.systems[0]?.analysis.findings ?? []
  expect(cells[4]).toHaveTextContent('1')
  expect(cells[5]?.textContent).toMatch(/^\d{4}-\d{2}-\d{2} → \d{4}-\d{2}-\d{2}$/)
  expect(cells[6]).toHaveTextContent(String(fs.filter((f) => f.level === 'red').length))
  expect(cells[7]).toHaveTextContent(String(fs.filter((f) => f.level === 'orange').length))
})

it('renders its section heading', () => {
  const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
  const deck = assembleDeckInput(
    ingestAsups([{ name: 'asup-rich.txt', bytes }]),
    { customer: 'Acme', lang: 'en', annex: false },
    new Date('2026-12-11T12:00:00'),
  )
  render(<SystemTable deck={deck} />)
  expect(screen.getByRole('heading', { name: 'Systems' })).toBeInTheDocument()
})
