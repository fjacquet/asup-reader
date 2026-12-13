// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useTheme } from '@/hooks/useTheme'
import { useAsupStore } from '@/store/asupStore'
import { SettingsBar } from './SettingsBar'

const st = () => useAsupStore.getState()

function Bar() {
  useTheme()
  return <SettingsBar />
}

describe('SettingsBar', () => {
  beforeEach(() => {
    st().setTheme('auto')
    st().setUnits('binary')
    st().setLang('en')
  })
  afterEach(() => {
    cleanup()
    st().setTheme('auto')
    st().setUnits('binary')
    st().setLang('fr')
  })

  it('selecting Deutsch sets lang and <html lang>', async () => {
    render(<Bar />)
    await userEvent.selectOptions(screen.getByLabelText('Language'), 'Deutsch')
    expect(st().lang).toBe('de')
    expect(document.documentElement.lang).toBe('de')
  })

  it('dark sets data-theme, auto removes it', async () => {
    render(<Bar />)
    await userEvent.selectOptions(screen.getByLabelText('Theme'), 'Dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    await userEvent.selectOptions(screen.getByLabelText('Theme'), 'Auto')
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })

  it('units select updates the store and labels follow the language', async () => {
    render(<Bar />)
    await userEvent.selectOptions(screen.getByLabelText('Units'), 'Decimal (GB / TB)')
    expect(st().units).toBe('decimal')
    st().setLang('fr')
    expect(await screen.findByRole('option', { name: 'Décimal (Go / To)' })).toBeTruthy()
    expect(screen.getByLabelText('Unités')).toBeTruthy()
  })
})
