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
      [...container.querySelectorAll('text')].find((e) => e.textContent === t)?.getAttribute('y'),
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
