import { gunzipSync, unzipSync } from 'fflate'

export interface DecodedFile {
  name: string
  text: string
}

const isGzip = (b: Uint8Array) => b[0] === 0x1f && b[1] === 0x8b
const isZip = (b: Uint8Array) => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04

// Keep .txt (any case) or extension-less entries.
const wanted = (path: string) => {
  const base = path.slice(path.lastIndexOf('/') + 1)
  return /\.txt$/i.test(base) || !base.includes('.')
}

// macOS Finder resource-fork entries.
const junk = /(^|\/)(__MACOSX\/|\._)/

export function decodeInput(name: string, bytes: Uint8Array): DecodedFile[] {
  try {
    if (isGzip(bytes)) return decodeInput(name.replace(/\.gz$/i, ''), gunzipSync(bytes))
    if (isZip(bytes)) {
      return Object.entries(unzipSync(bytes))
        .filter(
          ([path]) =>
            !path.endsWith('/') && !junk.test(path) && (wanted(path) || /\.gz$/i.test(path)),
        )
        .flatMap(([path, data]) => decodeInput(`${name}/${path}`, data))
    }
  } catch (e) {
    throw new Error(`unreadable: ${e instanceof Error ? e.message : String(e)}`)
  }
  return [{ name, text: new TextDecoder('utf-8').decode(bytes) }]
}
