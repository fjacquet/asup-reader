import { strToU8 } from 'fflate'
import { expect, it, vi } from 'vitest'
import { ingestAsups } from './ingest'

vi.mock('./parser/parseAsup', async (orig) => ({
  ...(await orig<typeof import('./parser/parseAsup')>()),
  parseAsup: () => {
    throw new TypeError('boom')
  },
}))

it('records unexpected parser errors instead of aborting the batch', () => {
  const r = ingestAsups([{ name: 'a.txt', bytes: strToU8('x') }])
  expect(r.failedFiles).toEqual([{ file: 'a.txt', reason: 'unreadable', detail: 'boom' }])
})
