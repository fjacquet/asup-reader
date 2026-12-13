import { describe, expect, it } from 'vitest'
import { THEME, TONE_COLOR } from './theme'

describe('theme', () => {
  it('pins palette B', () => {
    expect(THEME).toEqual({
      primary: '2F6F7E',
      accent: '8FB8C9',
      text: '2B3440',
      sub: '6B7480',
      surface: 'F7F8FA',
      track: 'E3E7EC',
      ok: '5A9E7C',
      orange: 'E3A23B',
      red: 'D9624E',
      unknown: 'B8BEC7',
      white: 'FFFFFF',
    })
  })
  it('never paints unknown like ok or like body text', () => {
    expect(TONE_COLOR.unknown).not.toBe(TONE_COLOR.ok)
    expect(TONE_COLOR.unknown).not.toBe(THEME.sub)
  })
})
