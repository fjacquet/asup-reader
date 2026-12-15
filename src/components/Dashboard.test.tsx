// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useAsupStore } from '@/store/asupStore'
import { Dashboard } from './Dashboard'

const bytes = (f: string) => new Uint8Array(readFileSync(join(__dirname, '../test/fixtures', f)))

describe('Dashboard', () => {
  beforeEach(() => {
    useAsupStore.getState().reset()
    useAsupStore.getState().setLang('en')
    useAsupStore.getState().addFiles([{ name: 'asup-rich.txt', bytes: bytes('asup-rich.txt') }])
  })
  afterEach(() => {
    cleanup()
    useAsupStore.getState().reset()
  })

  it('renders the summary and 23 detail sections, no fleet for one system', () => {
    const { container } = render(<Dashboard />)
    expect(container.querySelector('#s0-summary')).not.toBeNull()
    expect(
      [...container.querySelectorAll('section[id^="s0-"]')].filter(
        (s) => !s.id.startsWith('s0-annex'),
      ).length,
    ).toBe(23)
    expect(container.querySelector('#fleet')).toBeNull()
  })

  it('nav links point to existing sections and is hidden in print', () => {
    const { container } = render(<Dashboard />)
    const nav = screen.getByRole('navigation', { name: 'Systems' })
    expect(nav.className).toContain('print:hidden')
    const links = nav.querySelectorAll('a')
    expect(links.length).toBeGreaterThan(0)
    for (const a of links) {
      expect(container.querySelector(a.getAttribute('href') as string)).not.toBeNull()
    }
  })

  it('groups views under foldable groups', () => {
    const { container } = render(<Dashboard />)
    const overview = container.querySelector('#s0-g-overview > details')
    expect(overview?.querySelector('#s0-summary')).not.toBeNull()
    for (const g of ['health', 'capacity', 'hardware'])
      expect(container.querySelector(`#s0-g-${g}`)).not.toBeNull()
  })

  it('section headings read Group · Label', () => {
    const { container } = render(<Dashboard />)
    expect(container.querySelector('#s0-errors h2')?.textContent).toBe('Health · Errors')
    expect(container.querySelector('#s0-summary h2')?.textContent).toBe('Overview · Summary')
  })

  it('header band shows the identity', () => {
    const { container } = render(<Dashboard />)
    const id = useAsupStore.getState().deck?.systems[0]?.history.latest.identity
    const head = container.querySelector('#s0-head')
    expect(head?.textContent).toContain(id?.hostname)
    expect(head?.textContent).toContain(id?.ddosVersion)
  })

  it('nav lists one link per rendered group', () => {
    const { container } = render(<Dashboard />)
    const nav = screen.getByRole('navigation', { name: 'Systems' })
    const links = [...nav.querySelectorAll('a[href^="#s0-g-"]')]
    expect(links.length).toBeGreaterThan(0)
    expect(links.length).toBe(container.querySelectorAll('[id^="s0-g-"]').length)
  })

  it('header band labels its meta', () => {
    const { container } = render(<Dashboard />)
    const id = useAsupStore.getState().deck?.systems[0]?.history.latest.identity
    const head = container.querySelector('#s0-head')
    const labels = [...(head?.querySelectorAll('dt') ?? [])].map((d) => d.textContent)
    expect(labels).toEqual(['Hostname', 'Model', 'Serial', 'DDOS', 'Generated'])
    expect(head?.textContent).toContain(id?.serial)
  })

  it('nav has one link per rendered view', () => {
    const { container } = render(<Dashboard />)
    const nav = screen.getByRole('navigation', { name: 'Systems' })
    const hrefs = [...nav.querySelectorAll('a[href^="#s0-"]')]
      .map((a) => a.getAttribute('href') as string)
      .filter((h) => h !== '#s0-head' && !h.startsWith('#s0-g-'))
    const sections = [...container.querySelectorAll('section[id^="s0-"]')].filter(
      (s) => !s.id.startsWith('s0-annex'),
    )
    expect(hrefs.length).toBe(sections.length)
    for (const h of hrefs) expect(container.querySelector(h)).not.toBeNull()
  })

  it('renders no empty group for a minimal system', () => {
    useAsupStore.getState().addFiles([{ name: 'b.txt', bytes: bytes('asup-minimal.txt') }])
    const { container } = render(<Dashboard />)
    const groups = container.querySelectorAll('[id^="s1-g-"]')
    expect(groups.length).toBeGreaterThan(0)
    for (const g of groups) expect(g.querySelector('section')).not.toBeNull()
    const nav = screen.getByRole('navigation', { name: 'Systems' })
    for (const a of nav.querySelectorAll('a[href^="#s1-g-"]'))
      expect(container.querySelector(a.getAttribute('href') as string)).not.toBeNull()
  })

  it('opens the group and the section when the hash points inside a folded group', () => {
    const { container } = render(<Dashboard />)
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    window.location.hash = '#s0-errors'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(container.querySelector<HTMLDetailsElement>('#s0-g-health > details')?.open).toBe(true)
    expect(container.querySelector<HTMLDetailsElement>('#s0-errors > details')?.open).toBe(true)
  })

  it('export panel is hidden in print and has named buttons and a labelled input', () => {
    render(<Dashboard />)
    const pptx = screen.getByRole('button', { name: 'Download PPTX' })
    expect(pptx.closest('.print\\:hidden')).not.toBeNull()
    expect(screen.getByRole('button', { name: 'Download Excel' })).toBeTruthy()
    expect(screen.getByLabelText('Customer')).toBeTruthy()
  })

  it('shows the fleet link for several systems', () => {
    useAsupStore.getState().addFiles([{ name: 'b.txt', bytes: bytes('asup-minimal.txt') }])
    const { container } = render(<Dashboard />)
    expect(useAsupStore.getState().deck?.systems.length).toBe(2)
    expect(container.querySelector('nav a[href="#fleet"]')).not.toBeNull()
  })

  it('collapse all folds every section, expand all opens them again', () => {
    const { container } = render(<Dashboard />)
    const open = () => [...container.querySelectorAll('details')].filter((d) => d.open).length
    const total = container.querySelectorAll('details').length
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    expect(open()).toBe(0)
    fireEvent.click(screen.getByRole('button', { name: 'Expand all' }))
    expect(open()).toBe(total)
  })

  it('opens a folded section when the hash points at it, and all of them before print', () => {
    const { container } = render(<Dashboard />)
    fireEvent.click(screen.getByRole('button', { name: 'Collapse all' }))
    window.location.hash = '#s0-summary'
    window.dispatchEvent(new HashChangeEvent('hashchange'))
    expect(container.querySelector<HTMLDetailsElement>('#s0-summary > details')?.open).toBe(true)
    window.dispatchEvent(new Event('beforeprint'))
    expect([...container.querySelectorAll('details')].every((d) => d.open)).toBe(true)
  })
})
