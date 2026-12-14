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

it('lights render a disc per cell with an accessible name, linked ones are anchors', () => {
  const cells = (v: string) =>
    Array.from({ length: 6 }, (_, i) => ({ label: `c${i}`, value: v, tone: 'ok' as const }))
  const chart: ChartModel = {
    kind: 'lights',
    cols: ['a', 'b', 'c', 'd', 'e', 'f'],
    rows: [
      { label: 'R1', link: 's0-x', cells: cells('1') },
      { label: 'R2', cells: cells('2') },
    ],
  }
  const { container } = render(<Chart chart={chart} />)
  const discs = container.querySelectorAll('[data-disc]')
  expect(discs).toHaveLength(12)
  expect(discs[0]?.getAttribute('aria-label')).toBe('a: 1')
  expect(discs[0]?.closest('a')?.getAttribute('href')).toBe('#s0-x')
  expect(discs[6]?.closest('a')).toBeNull()
  expect(container.querySelector('a[href="#s0-x"]')?.textContent).toContain('R1')
  const v = container.querySelector('[data-value]') as HTMLElement
  expect(v.getAttribute('style')).toContain('--color-text')
  expect(container.innerHTML).not.toContain('text-white')
})

it('lights show their colour key under the grid', () => {
  const chart: ChartModel = {
    kind: 'lights',
    cols: ['a'],
    rows: [{ label: 'R', cells: [{ label: 'a', value: '1', tone: 'ok' }] }],
    legend: [{ tone: 'ok', label: 'KEY-OK' }, { label: 'KEY-NOTE' }],
  }
  const { container } = render(<Chart chart={chart} />)
  expect([...container.querySelectorAll('li')].map((l) => l.textContent)).toEqual([
    'KEY-OK',
    'KEY-NOTE',
  ])
})

it('a single-series bar with per-point tones lists its categories in a legend', () => {
  const coloured: ChartModel = {
    kind: 'bar',
    horizontal: false,
    categories: ['Alpha', 'Beta'],
    series: [{ name: 's', values: [1, 2], tone: 'accent', tones: ['ok', 'orange'] }],
  }
  const { container } = render(<Chart chart={coloured} />)
  expect([...container.querySelectorAll('li')].map((l) => l.textContent)).toEqual(['Alpha', 'Beta'])
  cleanup()
  const plain = render(
    <Chart chart={{ ...coloured, series: [{ name: 's', values: [1, 2], tone: 'accent' }] }} />,
  )
  expect(plain.container.querySelectorAll('li')).toHaveLength(0)
})

it('a cell link wins over the row link; the label keeps the row link', () => {
  const chart: ChartModel = {
    kind: 'lights',
    cols: ['a', 'b'],
    rows: [
      {
        label: 'R',
        link: 's0-row',
        cells: [
          { label: 'a', value: '1', tone: 'ok', link: 's0-detail' },
          { label: 'b', value: '2', tone: 'ok' },
        ],
      },
      { label: '', cells: [{ label: 'a', value: '3', tone: 'ok', link: 's0-only' }] },
    ],
  }
  const { container } = render(<Chart chart={chart} />)
  const discs = container.querySelectorAll('[data-disc]')
  expect(discs[0]?.closest('a')?.getAttribute('href')).toBe('#s0-detail')
  expect(discs[1]?.closest('a')?.getAttribute('href')).toBe('#s0-row')
  expect(discs[2]?.closest('a')?.getAttribute('href')).toBe('#s0-only')
  expect(container.querySelector('a[href="#s0-row"]')?.textContent).toContain('R')
})

it('area under a solid line only: one polygon at fill-opacity 0.2', () => {
  const chart: ChartModel = {
    kind: 'line',
    categories: ['a', 'b'],
    series: [
      { name: 'use', values: [1, 2], tone: 'primary' },
      { name: 'limit', values: [3, 3], tone: 'red', dashed: true },
    ],
  }
  const { container } = render(<Chart chart={chart} />)
  const polys = container.querySelectorAll('polygon')
  expect(polys).toHaveLength(1)
  expect(polys[0]?.getAttribute('fill-opacity')).toBe('0.2')
})
