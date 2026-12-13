// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAsupStore } from '@/store/asupStore'
import { triggerDownload } from '@/utils/download'
import { ExportPanel } from './ExportPanel'

vi.mock('@/utils/download', async (orig) => ({
  ...(await orig<typeof import('@/utils/download')>()),
  triggerDownload: vi.fn(),
}))

describe('ExportPanel', () => {
  beforeEach(() => {
    useAsupStore.getState().reset()
    useAsupStore.getState().setLang('en')
    useAsupStore.getState().addFiles([
      {
        name: 'asup-rich.txt',
        bytes: new Uint8Array(readFileSync(join(__dirname, '../test/fixtures/asup-rich.txt'))),
      },
    ])
  })
  afterEach(() => {
    cleanup()
    useAsupStore.getState().reset()
    vi.clearAllMocks()
  })

  it('typing a customer updates the deck', async () => {
    render(<ExportPanel />)
    await userEvent.type(screen.getByLabelText('Customer'), 'Acme')
    expect(useAsupStore.getState().deck?.customer).toBe('Acme')
  })

  it('has no language select (moved to the settings bar)', () => {
    render(<ExportPanel />)
    expect(screen.queryByLabelText('Language')).toBeNull()
  })

  it('downloads a pptx', async () => {
    render(<ExportPanel />)
    await userEvent.click(screen.getByRole('button', { name: 'Download PPTX' }))
    await waitFor(() => expect(triggerDownload).toHaveBeenCalled())
    const [data, name] = vi.mocked(triggerDownload).mock.calls[0] ?? []
    expect(name).toMatch(/\.pptx$/)
    expect((data as ArrayBuffer).byteLength).toBeGreaterThan(0)
  })

  it('disables buttons without a deck', () => {
    useAsupStore.getState().reset()
    render(<ExportPanel />)
    expect(screen.getByRole('button', { name: 'Download Excel' })).toBeDisabled()
  })
})
