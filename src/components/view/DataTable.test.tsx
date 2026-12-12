// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { DataTable } from './DataTable'

afterEach(cleanup)

it('shows every row', () => {
  const rows = Array.from({ length: 40 }, (_, i) => [`r${i}`, 'x'])
  const { container } = render(<DataTable table={{ headers: ['a', 'b'], rows }} />)
  expect(container.querySelectorAll('tbody tr')).toHaveLength(40)
  expect(container.querySelectorAll('th[scope="col"]')).toHaveLength(2)
})

it('shows a 200-char cell in full', () => {
  const long = 'x'.repeat(200)
  render(<DataTable table={{ headers: ['a'], rows: [[long]] }} />)
  expect(screen.getByText(long)).toBeTruthy()
})

it('fills the first cell from the row tone', () => {
  const { container } = render(
    <DataTable table={{ headers: ['a'], rows: [['x'], ['y']], tones: ['red', undefined] }} />,
  )
  const cells = container.querySelectorAll('tbody td')
  expect((cells[0] as HTMLElement).getAttribute('style')).toContain('--color-red')
  expect((cells[1] as HTMLElement).getAttribute('style')).toBeNull()
})
