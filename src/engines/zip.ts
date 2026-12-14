import { inflateSync } from 'fflate'

/** Random access to the bytes of one input: a File slice in the browser, a file handle in node. */
export interface ByteSource {
  size: number
  read(offset: number, length: number): Promise<Uint8Array>
}

export const bytesSource = (bytes: Uint8Array): ByteSource => ({
  size: bytes.length,
  read: async (offset, length) => bytes.subarray(offset, offset + length),
})

export interface ZipEntry {
  path: string
  method: number
  encrypted: boolean
  compressedSize: number
  localOffset: number
}

const u16 = (b: Uint8Array, o: number) => (b[o] ?? 0) | ((b[o + 1] ?? 0) << 8)
const u32 = (b: Uint8Array, o: number) => (u16(b, o) | (u16(b, o + 2) << 16)) >>> 0
// 64-bit values stay exact below 2^53, far above any real archive.
const u64 = (b: Uint8Array, o: number) => u32(b, o) + u32(b, o + 4) * 2 ** 32

const EOCD_MAX = 22 + 65_535 // fixed part + longest comment
const CD_MAX = 256 * 1024 * 1024

/**
 * Entries of a zip, from its central directory. The directory states every size and offset
 * (zip64 included), so entry data is never found by scanning for signatures.
 */
export async function listZip(src: ByteSource): Promise<ZipEntry[]> {
  const tailLen = Math.min(src.size, EOCD_MAX)
  const tail = await src.read(src.size - tailLen, tailLen)
  let e = -1
  for (let i = tail.length - 22; i >= 0; i--)
    if (u32(tail, i) === 0x06054b50) {
      e = i
      break
    }
  if (e < 0) throw new Error('not a zip: no end-of-central-directory record')
  let count = u16(tail, e + 10)
  let cdSize = u32(tail, e + 12)
  let cdOffset = u32(tail, e + 16)
  if (count === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    const loc = tail.subarray(Math.max(0, e - 20), e)
    if (loc.length < 20 || u32(loc, 0) !== 0x07064b50)
      throw new Error('zip64 archive without a zip64 locator')
    const rec = await src.read(u64(loc, 8), 56)
    if (u32(rec, 0) !== 0x06064b50) throw new Error('bad zip64 end-of-central-directory record')
    count = u64(rec, 32)
    cdSize = u64(rec, 40)
    cdOffset = u64(rec, 48)
  }
  if (cdSize > CD_MAX) throw new Error('central directory too large')
  const cd = await src.read(cdOffset, cdSize)
  const out: ZipEntry[] = []
  let p = 0
  for (let n = 0; n < count; n++) {
    if (p + 46 > cd.length || u32(cd, p) !== 0x02014b50)
      throw new Error(`corrupt central directory at entry ${n + 1} of ${count}`)
    const flags = u16(cd, p + 8)
    const nameLen = u16(cd, p + 28)
    const extraLen = u16(cd, p + 30)
    const commentLen = u16(cd, p + 32)
    let compressedSize = u32(cd, p + 20)
    let localOffset = u32(cd, p + 42)
    const uncompressed = u32(cd, p + 24)
    const name = cd.subarray(p + 46, p + 46 + nameLen)
    // zip64 extra field: only the 32-bit fields set to 0xFFFFFFFF are present, in this order.
    let x = p + 46 + nameLen
    const xEnd = x + extraLen
    while (x + 4 <= xEnd) {
      const id = u16(cd, x)
      const len = u16(cd, x + 2)
      if (id === 1) {
        let q = x + 4
        if (uncompressed === 0xffffffff) q += 8
        if (compressedSize === 0xffffffff) {
          compressedSize = u64(cd, q)
          q += 8
        }
        if (localOffset === 0xffffffff) localOffset = u64(cd, q)
      }
      x += 4 + len
    }
    out.push({
      path: new TextDecoder(flags & 0x800 ? 'utf-8' : 'latin1').decode(name),
      method: u16(cd, p + 10),
      encrypted: (flags & 1) !== 0,
      compressedSize,
      localOffset,
    })
    p += 46 + nameLen + extraLen + commentLen
  }
  return out
}

/** The decompressed bytes of one entry; throws a readable error when it cannot be read. */
export async function readEntry(src: ByteSource, e: ZipEntry): Promise<Uint8Array> {
  if (e.encrypted) throw new Error('encrypted entry')
  const head = await src.read(e.localOffset, 30)
  if (u32(head, 0) !== 0x04034b50) throw new Error('bad local header')
  const start = e.localOffset + 30 + u16(head, 26) + u16(head, 28)
  const raw = await src.read(start, e.compressedSize)
  if (raw.length !== e.compressedSize) throw new Error('truncated entry')
  if (e.method === 0) return raw
  if (e.method === 8) return inflateSync(raw)
  throw new Error(`unsupported compression method ${e.method}`)
}
