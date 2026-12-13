// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { Tile } from './Tile'

afterEach(cleanup)

it('a linked tile is an anchor to the section', () => {
  render(<Tile tile={{ label: 'Cyber', value: '3', tone: 'red', link: 's0-cyber' }} />)
  expect(screen.getByRole('link').getAttribute('href')).toBe('#s0-cyber')
})

it('an unlinked tile is not a link', () => {
  render(<Tile tile={{ label: 'Cyber', value: '3', tone: 'red' }} />)
  expect(screen.queryByRole('link')).toBeNull()
})

it('an unknown tile is never green', () => {
  const { container } = render(<Tile tile={{ label: 'L', value: 'n/a', tone: 'unknown' }} />)
  expect(container.innerHTML).not.toContain('--color-green')
  expect(container.innerHTML).toContain('--color-unknown')
})
