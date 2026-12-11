// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { assembleDeckInput } from '@engines/assemble'
import { ingestAsups } from '@engines/ingest'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { useAsupStore } from '@/store/asupStore'
import { ParseWarnings } from './ParseWarnings'

beforeEach(() => useAsupStore.getState().setLang('en'))
afterEach(() => {
  cleanup()
  useAsupStore.getState().reset()
})

const deck = (extra: { name: string; bytes: Uint8Array }[] = []) => {
  const bytes = new Uint8Array(readFileSync('src/test/fixtures/asup-rich.txt'))
  return assembleDeckInput(
    ingestAsups([{ name: 'asup-rich.txt', bytes }, ...extra]),
    { customer: 'Acme', lang: 'en', annex: false },
    new Date('2026-12-11T12:00:00'),
  )
}

it('lists a failed file with its reason', () => {
  const junk = { name: 'junk.txt', bytes: new TextEncoder().encode('not an asup') }
  render(<ParseWarnings deck={deck([junk])} />)
  expect(screen.getByText(/junk\.txt/)).toHaveTextContent('not an ASUP')
})

it('shows none for a clean deck', () => {
  const d = deck()
  for (const s of d.systems) s.history.latest.warnings = []
  render(<ParseWarnings deck={d} />)
  expect(screen.getByText('No warnings')).toBeInTheDocument()
})

it('renders its section heading', () => {
  render(<ParseWarnings deck={deck()} />)
  expect(screen.getByRole('heading', { name: 'Parse warnings' })).toBeInTheDocument()
})
