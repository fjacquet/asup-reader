export function exportFileName(customer: string, now: Date, ext: 'pptx' | 'xlsx'): string {
  const slug =
    customer
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .replace(/[^A-Za-z0-9_-]/g, '_')
      .slice(0, 40) || 'deck'
  const p = (n: number) => String(n).padStart(2, '0')
  const date = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`
  return `asup_${slug}_${date}.${ext}`
}

export function triggerDownload(
  data: ArrayBuffer | Uint8Array,
  fileName: string,
  mime: string,
): void {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type: mime }))
  try {
    const a = document.createElement('a')
    a.href = url
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  } finally {
    // Defer revocation so the click handler completes before the URL goes.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}
