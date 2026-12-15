// @vitest-environment jsdom
import type { View } from '@engines/views/types'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { ViewSection } from './ViewSection'

afterEach(cleanup)

const view: View = {
  id: 's0-summary',
  kind: 'summary',
  title: 'Summary title',
  subtitle: 'Sub',
  tiles: [{ label: 'T', value: '1', tone: 'ok', link: 's0-x' }],
  charts: [],
  tables: [{ headers: ['h'], rows: [['c']] }],
  facts: [{ label: 'Model', value: 'DD9400' }],
  text: ['para'],
  notes: ['note'],
}

it('renders id, title, facts, text and notes', () => {
  const { container } = render(<ViewSection view={view} />)
  expect(container.querySelector('section#s0-summary')).toBeTruthy()
  expect(screen.getByRole('heading', { level: 2 }).textContent).toBe('Summary title')
  expect(container.querySelector('dt')?.textContent).toBe('Model')
  expect(container.querySelector('dd')?.textContent).toBe('DD9400')
  expect(screen.getByText('para')).toBeTruthy()
  expect(screen.getByText('note').className).toContain('italic')
})

it('annex wraps the body in details with the title once', () => {
  const { container } = render(<ViewSection view={{ ...view, id: 's0-annex-1', kind: 'annex' }} />)
  expect(container.querySelector('details > summary')?.textContent).toBe('Summary title')
  expect(screen.queryByRole('heading', { level: 2 })).toBeNull()
  expect(screen.getAllByText('Summary title')).toHaveLength(1)
})

it('a regular section is a details, open by default, with an h2 summary', () => {
  const { container } = render(<ViewSection view={view} />)
  const d = container.querySelector('details')
  expect(d?.open).toBe(true)
  expect(d?.querySelector('summary > h2')?.textContent).toBe('Summary title')
})

it('with a heading, h2 is the heading and the title becomes a subtitle', () => {
  const { container } = render(<ViewSection view={view} heading="Health · Errors" />)
  const h2 = screen.getByRole('heading', { level: 2 })
  expect(h2.textContent).toBe('Health · Errors')
  expect(container.querySelector('section')?.textContent).toContain('Summary title')
  expect(h2.textContent).not.toContain('Summary title')
})

it('flags the worst tone of its tiles and facts as the section status', () => {
  const v = {
    ...view,
    tiles: [
      { label: 'A', value: '1', tone: 'orange' as const },
      { label: 'B', value: '2', tone: 'red' as const },
    ],
    facts: [{ label: 'F', value: 'x', tone: 'ok' as const }],
  }
  const { container } = render(<ViewSection view={v} />)
  expect(container.querySelector('section')?.getAttribute('data-status')).toBe('red')
})

it('has no status when no tile or fact carries a verdict', () => {
  const v = { ...view, tiles: [], facts: [{ label: 'F', value: 'x' }] }
  const { container } = render(<ViewSection view={v} />)
  expect(container.querySelector('section')?.hasAttribute('data-status')).toBe(false)
})

it('an annex section starts folded', () => {
  const { container } = render(<ViewSection view={{ ...view, id: 's0-annex-1', kind: 'annex' }} />)
  expect(container.querySelector('details')?.open).toBe(false)
})

const tableOf = (container: HTMLElement) => container.querySelector('section details details')

const chart = { kind: 'doughnut' as const, slices: [{ label: 'A', value: 1, tone: 'ok' as const }] }
const longTable = { headers: ['h'], rows: Array.from({ length: 13 }, (_, i) => [`r${i}`]) }

it('folds a long table under a chart', () => {
  const { container } = render(
    <ViewSection view={{ ...view, tiles: [], facts: [], charts: [chart], tables: [longTable] }} />,
  )
  expect(tableOf(container)?.hasAttribute('open')).toBe(false)
})

it('opens a short table even under a chart', () => {
  const { container } = render(
    <ViewSection view={{ ...view, tiles: [], facts: [], charts: [chart] }} />,
  )
  expect(tableOf(container)?.hasAttribute('open')).toBe(true)
})

it('opens a table when there is no tile and no chart', () => {
  const { container } = render(<ViewSection view={{ ...view, tiles: [], facts: [] }} />)
  expect(tableOf(container)?.hasAttribute('open')).toBe(true)
})

it('opens a table when the view has facts but no tile and no chart', () => {
  const { container } = render(<ViewSection view={{ ...view, tiles: [] }} />)
  expect(tableOf(container)?.hasAttribute('open')).toBe(true)
})

it('folds a long table under tiles and titles the summary with the row count', () => {
  const { container } = render(<ViewSection view={{ ...view, tables: [longTable] }} />)
  expect(tableOf(container)?.hasAttribute('open')).toBe(false)
  expect(tableOf(container)?.querySelector('summary')?.textContent).toMatch(
    /^Summary title — 13 (lignes|rows)$/,
  )
})
