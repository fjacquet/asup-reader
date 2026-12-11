import { describe, expect, it } from 'vitest'
import { exportFileName } from './download'

describe('exportFileName', () => {
  const now = new Date(2026, 11, 11)
  it('slugifies accents and symbols', () => {
    expect(exportFileName('Acme / Société', now, 'pptx')).toBe(
      'asup_Acme___Societe_2026-12-11.pptx',
    )
  })
  it('falls back to deck', () => {
    expect(exportFileName('', now, 'xlsx')).toBe('asup_deck_2026-12-11.xlsx')
  })
  it('caps the slug at 40 chars', () => {
    expect(exportFileName('a'.repeat(60), now, 'pptx')).toBe(
      `asup_${'a'.repeat(40)}_2026-12-11.pptx`,
    )
  })
})
