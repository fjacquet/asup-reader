// @vitest-environment jsdom
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAsupStore } from '@/store/asupStore'
import { triggerDownload } from '@/utils/download'
import App from './App'

vi.mock('@/utils/download', async (orig) => ({
  ...(await orig<typeof import('@/utils/download')>()),
  triggerDownload: vi.fn(),
}))

const fixture = (name: string) =>
  new File([readFileSync(join(__dirname, 'test/fixtures', name))], name)

describe('App', () => {
  beforeEach(() => useAsupStore.getState().setLang('en'))
  afterEach(() => {
    cleanup()
    useAsupStore.getState().reset()
    vi.restoreAllMocks()
    vi.clearAllMocks()
  })

  it('shows the dashboard after uploading an ASUP', async () => {
    render(<App />)
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    expect((await screen.findAllByText('ddtest-0001-b')).length).toBeGreaterThan(0)
    expect(screen.getByRole('button', { name: 'Download PPTX' })).toBeEnabled()
    expect(document.documentElement.lang).toBe('en')
  })

  it('keeps the hero for a non-ASUP file', async () => {
    render(<App />)
    await userEvent.upload(screen.getByTestId('drop-input'), new File(['hello'], 'x.txt'))
    expect(await screen.findByText('No Data Domain ASUP recognised')).toBeInTheDocument()
    expect(screen.getByText('Drop your ASUP files')).toBeInTheDocument()
  })

  it('has exactly one h1 in the hero and in the dashboard', async () => {
    render(<App />)
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
    expect(screen.getByRole('heading', { level: 1, name: 'ASUP reader' })).toBeInTheDocument()
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    await screen.findByRole('button', { name: 'Start over' })
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1)
  })

  it('returns to the hero on reset', async () => {
    render(<App />)
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    await userEvent.click(await screen.findByRole('button', { name: 'Start over' }))
    expect(screen.getByText('Drop your ASUP files')).toBeInTheDocument()
  })

  it('keeps one system and one point when the same file is dropped twice', async () => {
    render(<App />)
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    await screen.findAllByText('ddtest-0001-b')
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    const { systems } = useAsupStore.getState().result ?? { systems: [] }
    expect(systems).toHaveLength(1)
    expect(systems[0]?.snapshots).toHaveLength(1)
    expect(document.querySelectorAll('nav a[href="#s0-summary"]')).toHaveLength(1)
  })

  it('merges a distinct second file into the dashboard', async () => {
    render(<App />)
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    await screen.findAllByText('ddtest-0001-b')
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-minimal.txt'))
    expect((await screen.findAllByText('dd-test-a')).length).toBeGreaterThan(0)
    expect(screen.getAllByText('ddtest-0001-b').length).toBeGreaterThan(0)
    expect(useAsupStore.getState().result?.systems).toHaveLength(2)
  })

  it('never calls fetch while ingesting and exporting', async () => {
    const f = vi.spyOn(globalThis, 'fetch')
    render(<App />)
    await userEvent.upload(screen.getByTestId('drop-input'), fixture('asup-rich.txt'))
    await userEvent.click(await screen.findByRole('button', { name: 'Download PPTX' }))
    await waitFor(() => expect(triggerDownload).toHaveBeenCalledTimes(1), { timeout: 10000 })
    // Excel is disabled while the PPTX builds
    await userEvent.click(await screen.findByRole('button', { name: 'Download Excel' }))
    expect(triggerDownload).toHaveBeenCalledTimes(2)
    expect(f).not.toHaveBeenCalled()
  })
})

describe('privacy source scan', () => {
  const FORBIDDEN = [
    'fetch(',
    'XMLHttpRequest',
    'WebSocket',
    'sendBeacon',
    'localStorage',
    'sessionStorage',
    'indexedDB',
  ]
  const walk = (dir: string): string[] =>
    readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
      const p = join(dir, e.name)
      if (e.isDirectory()) return e.name === 'test' ? [] : walk(p)
      return /\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) ? [p] : []
    })

  it('has no network or storage API in shipped source', () => {
    const hits = walk(__dirname).flatMap((f) => {
      const src = readFileSync(f, 'utf8')
      // prefs.ts stores only theme/lang/units, never ASUP content
      const forbidden = f.endsWith('store/prefs.ts')
        ? FORBIDDEN.filter((s) => s !== 'localStorage')
        : FORBIDDEN
      return forbidden.filter((s) => src.includes(s)).map((s) => `${f}: ${s}`)
    })
    expect(hits).toEqual([])
  })
})
