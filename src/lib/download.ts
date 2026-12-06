export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export function downloadBytes(
  bytes: Uint8Array | ArrayBuffer,
  filename: string,
  mime = 'application/pdf',
): void {
  const part: BlobPart =
    bytes instanceof Uint8Array
      ? (bytes.slice().buffer as ArrayBuffer)
      : bytes
  downloadBlob(new Blob([part], { type: mime }), filename)
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename)
}
