// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { assembleDeckInput } from '@engines/assemble'
import { ingestAsups } from '@engines/ingest'
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { SystemTable } from './SystemTable'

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
  expect(screen.getAllByRole('cell')[4]).toHaveTextContent('1')
})
