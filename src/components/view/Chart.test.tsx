// @vitest-environment jsdom
import type { Chart as ChartModel } from '@engines/views/types'
import { cleanup, render } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Chart } from './Chart'

afterEach(cleanup)

it('doughnut renders one path per slice and a legend', () => {
  const chart: ChartModel = {
    kind: 'doughnut',
    slices: [
      { label: 'A', value: 1, tone: 'ok' },
      { label: 'B', value: 2, tone: 'orange' },
      { label: 'C', value: 3, tone: 'red' },
    ],
  }
  const { container } = render(<Chart chart={chart} />)
  expect(container.querySelectorAll('svg path')).toHaveLength(3)
  expect(container.querySelectorAll('li')).toHaveLength(3)
  expect(container.querySelector('svg')?.getAttribute('aria-label')).toBe('A, B, C')
})

it('dashed series carries stroke-dasharray', () => {
  const chart: ChartModel = {
    kind: 'line',
    categories: ['a', 'b', 'c'],
    series: [
      { name: 'use', values: [1, 2, 3], tone: 'primary' },
      { name: 'limit', values: [3, 3, 3], tone: 'red', dashed: true },
    ],
  }
  const { container } = render(<Chart chart={chart} />)
  const lines = container.querySelectorAll('polyline')
  expect(lines).toHaveLength(2)
  expect(lines[0]?.getAttribute('stroke-dasharray')).toBeNull()
  expect(lines[1]?.getAttribute('stroke-dasharray')).toBe('6 4')
})

it('horizontal bar puts the first category on top', () => {
  const chart: ChartModel = {
    kind: 'bar',
    horizontal: true,
    categories: ['first', 'second', 'third'],
    series: [{ name: 's', values: [3, 2, 1], tone: 'accent' }],
  }
  const { container } = render(<Chart chart={chart} />)
  const y = (t: string) =>
    Number(
      [...container.querySelectorAll('text')]
        .find((e) => e.querySelector('title')?.textContent === t)
        ?.getAttribute('y'),
    )
  expect(y('first')).toBeLessThan(y('second'))
  expect(y('second')).toBeLessThan(y('third'))
})

it('line chart shows at most 12 x labels', () => {
  const categories = Array.from({ length: 40 }, (_, i) => `d${i}`)
  const chart: ChartModel = {
    kind: 'line',
    categories,
    series: [{ name: 's', values: categories.map((_, i) => i), tone: 'primary' }],
  }
  const { container } = render(<Chart chart={chart} />)
  const labels = [...container.querySelectorAll('text')].filter((e) =>
    e.textContent?.startsWith('d'),
  )
  expect(labels.length).toBeLessThanOrEqual(12)
})

it('bar applies per-point tones and prints value labels', () => {
  const chart: ChartModel = {
    kind: 'bar',
    horizontal: false,
    categories: ['a', 'b'],
    series: [{ name: 's', values: [5, 2.5], tone: 'accent', tones: ['orange', 'accent'] }],
  }
  const { container } = render(<Chart chart={chart} />)
  const rects = container.querySelectorAll('rect')
  expect(rects[0]?.getAttribute('style')).toContain('--color-orange')
  expect(rects[1]?.getAttribute('style')).toContain('--color-accent')
  const texts = [...container.querySelectorAll('text')].map((e) => e.textContent)
  expect(texts).toContain('5')
  expect(texts).toContain('2.5')
})

it('long bar labels are trimmed and keep the full text in a title', () => {
  const long = 'a-very-long-mtree-path/that/overflows'
  const chart: ChartModel = {
    kind: 'bar',
    horizontal: true,
    categories: [long],
    series: [{ name: 's', values: [1], tone: 'accent' }],
  }
  const { container } = render(<Chart chart={chart} />)
  const t = [...container.querySelectorAll('text')].find((e) => e.querySelector('title'))
  expect(t?.querySelector('title')?.textContent).toBe(long)
  expect(container.innerHTML).toContain('…')
})

it('percent doughnut legend shows shares of the total, not the raw values', () => {
  const chart: ChartModel = {
    kind: 'doughnut',
    percent: true,
    slices: [
      { label: 'Used', value: 750, tone: 'orange' },
      { label: 'Avail', value: 250, tone: 'ok' },
    ],
  }
  const { container } = render(<Chart chart={chart} />)
  const items = [...container.querySelectorAll('li')].map((li) => li.textContent)
  expect(items.join('|')).toContain('75')
  expect(items.join('|')).not.toContain('750')
})
