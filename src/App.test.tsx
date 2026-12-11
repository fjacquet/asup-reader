// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import App from './App'

it('renders the title heading', () => {
  render(<App />)
  expect(screen.getByRole('heading', { name: 'ASUP reader' })).toBeInTheDocument()
})
