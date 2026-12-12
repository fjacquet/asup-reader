// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DropZone } from './DropZone'

afterEach(cleanup)

const file = (n: string) => new File(['x'], n)

describe('DropZone', () => {
  it('filters by extension, case-insensitive', async () => {
    const onFiles = vi.fn()
    render(<DropZone onFiles={onFiles} busy={false} variant="hero" />)
    await userEvent
      .setup({ applyAccept: false })
      .upload(screen.getByTestId('drop-input'), [
        file('a.txt'),
        file('b.GZ'),
        file('c.pdf'),
        file('d.XLSX'),
      ])
    expect(onFiles).toHaveBeenCalledTimes(1)
    expect(onFiles.mock.calls[0]?.[0].map((f: File) => f.name)).toEqual(['a.txt', 'b.GZ', 'd.XLSX'])
  })

  it('ignores a selection with no accepted file', async () => {
    const onFiles = vi.fn()
    render(<DropZone onFiles={onFiles} busy={false} variant="hero" />)
    await userEvent
      .setup({ applyAccept: false })
      .upload(screen.getByTestId('drop-input'), file('c.pdf'))
    expect(onFiles).not.toHaveBeenCalled()
  })

  it('disables the input while busy', () => {
    render(<DropZone onFiles={vi.fn()} busy variant="compact" />)
    expect((screen.getByTestId('drop-input') as HTMLInputElement).disabled).toBe(true)
  })

  it('hero shows the privacy line, compact does not', () => {
    const { rerender } = render(<DropZone onFiles={vi.fn()} busy={false} variant="hero" />)
    expect(screen.getByText(/100\s?%/)).toBeTruthy()
    rerender(<DropZone onFiles={vi.fn()} busy={false} variant="compact" />)
    expect(screen.queryByText(/100\s?%/)).toBeNull()
  })

  it('advertises xlsx in the file picker', () => {
    render(<DropZone onFiles={vi.fn()} busy={false} variant="hero" />)
    expect(screen.getByTestId('drop-input').getAttribute('accept')).toBe('.txt,.gz,.zip,.xlsx')
  })
})
