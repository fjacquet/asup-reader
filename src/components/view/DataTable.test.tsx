// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DataTable } from './DataTable'

afterEach(cleanup)

it('shows every row', () => {
  const rows = Array.from({ length: 40 }, (_, i) => [`r${i}`, 'x'])
  const { container } = render(<DataTable viewTitle="V" table={{ headers: ['a', 'b'], rows }} />)
  expect(container.querySelectorAll('tbody tr')).toHaveLength(40)
  expect(container.querySelectorAll('th[scope="col"]')).toHaveLength(2)
})

it('shows a 200-char cell in full', () => {
  const long = 'x'.repeat(200)
  render(<DataTable viewTitle="V" table={{ headers: ['a'], rows: [[long]] }} />)
  expect(screen.getByText(long)).toBeTruthy()
})

it('fills the first cell from the row tone', () => {
  const { container } = render(
    <DataTable
      viewTitle="V"
      table={{ headers: ['a'], rows: [['x'], ['y']], tones: ['red', undefined] }}
    />,
  )
  const cells = container.querySelectorAll('tbody td')
  expect((cells[0] as HTMLElement).getAttribute('style')).toContain('--color-red')
  expect((cells[1] as HTMLElement).getAttribute('style')).toBeNull()
})

it('is a focusable labelled scroll region with a sticky header', () => {
  const { container } = render(
    <DataTable viewTitle="View" table={{ headers: ['a'], rows: [['x']] }} />,
  )
  const r = container.querySelector('[role="region"]') as HTMLElement
  expect(r.getAttribute('tabindex')).toBe('0')
  expect(r.getAttribute('aria-label')).toBe('View')
  expect(r.style.maxBlockSize).toBe('min(500px, 80vh)')
  expect(r.style.overflow).toBe('auto')
  expect(container.querySelector('thead')?.className).toContain('sticky')
})

it('labels the region with the table title when there is one', () => {
  const { container } = render(
    <DataTable viewTitle="View" table={{ title: 'Own', headers: ['a'], rows: [] }} />,
  )
  expect(container.querySelector('[role="region"]')?.getAttribute('aria-label')).toBe('Own')
})
