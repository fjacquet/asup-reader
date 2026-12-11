import { gzipSync, strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { decodeInput } from './decode'

describe('decodeInput', () => {
  it('passes plain text through', () => {
    expect(decodeInput('a.txt', strToU8('abc'))).toEqual([{ name: 'a.txt', text: 'abc' }])
  })

  it('gunzips', () => {
    expect(decodeInput('a.txt.gz', gzipSync(strToU8('abc')))).toEqual([
      { name: 'a.txt', text: 'abc' },
    ])
  })

  it('unzips txt entries only', () => {
    const zip = zipSync({ 'x/a.txt': strToU8('1'), 'b.TXT': strToU8('2'), 'c.pdf': strToU8('3') })
    expect(decodeInput('bundle.zip', zip).map((f) => f.name)).toEqual([
      'bundle.zip/x/a.txt',
      'bundle.zip/b.TXT',
    ])
  })

  it('skips macOS zip junk', () => {
    const zip = zipSync({
      'a.txt': strToU8('1'),
      '__MACOSX/._a.txt': strToU8('2'),
      'x/._b.txt': strToU8('3'),
    })
    expect(decodeInput('z.zip', zip).map((f) => f.name)).toEqual(['z.zip/a.txt'])
  })

  it('decodes a gz inside a zip', () => {
    const zip = zipSync({ 'a.txt.gz': gzipSync(strToU8('hi')) })
    expect(decodeInput('z.zip', zip)).toEqual([{ name: 'z.zip/a.txt', text: 'hi' }])
  })

  it('throws unreadable on a truncated zip', () => {
    const zip = zipSync({ 'a.txt': strToU8('abc') }).slice(0, 10)
    expect(() => decodeInput('bad.zip', zip)).toThrow(/^unreadable/)
  })
})
