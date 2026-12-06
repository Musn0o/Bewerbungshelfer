import * as pdfjsLib from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.js?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl

export { pdfjsLib }

export type PdfDocumentProxy = Awaited<ReturnType<typeof pdfjsLib.getDocument>['promise']>

function toCopy(data: ArrayBuffer | Uint8Array): Uint8Array {
  if (data instanceof Uint8Array) return data.slice()
  return new Uint8Array(data.slice(0))
}

export async function openPdf(data: ArrayBuffer | Uint8Array) {
  const task = pdfjsLib.getDocument({
    data: toCopy(data),
    isEvalSupported: false,
    useWorkerFetch: false,
    verbosity: 0,
  })
  return task.promise
}

export async function getPdfPageCount(data: ArrayBuffer | Uint8Array): Promise<number> {
  const doc = await openPdf(data)
  try {
    return doc.numPages
  } finally {
    await doc.destroy()
  }
}

export async function renderPdfPage(
  doc: PdfDocumentProxy,
  pageNumber: number,
  canvas: HTMLCanvasElement,
  cssWidth?: number,
  pixelRatio = typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
): Promise<void> {
  const page = await doc.getPage(pageNumber)
  try {
    const baseViewport = page.getViewport({ scale: 1 })
    const availableWidth = cssWidth ?? baseViewport.width
    const scale = availableWidth / baseViewport.width
    const ratio = Math.min(Math.max(pixelRatio, 1), 3)
    const viewport = page.getViewport({ scale: scale * ratio })

    canvas.width = Math.max(1, Math.floor(viewport.width))
    canvas.height = Math.max(1, Math.floor(viewport.height))
    canvas.style.width = '100%'
    canvas.style.height = 'auto'

    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D context unavailable')
    context.save()
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.restore()

    await page.render({
      canvasContext: context,
      viewport,
      background: '#ffffff',
    }).promise
  } finally {
    page.cleanup()
  }
}

export async function renderPdfFirstPageToCanvas(
  data: ArrayBuffer | Uint8Array,
  canvas: HTMLCanvasElement,
  cssWidth: number,
): Promise<number> {
  const doc = await openPdf(data)
  try {
    await renderPdfPage(doc, 1, canvas, cssWidth)
    return doc.numPages
  } finally {
    await doc.destroy()
  }
}

export async function renderPdfThumbnail(
  data: ArrayBuffer | Uint8Array,
  width = 150,
): Promise<string> {
  const { thumbnail } = await inspectPdf(data, width)
  return thumbnail
}

export interface PdfInfo {
  pageCount: number
  thumbnail: string
}

/** Opens the PDF once to get both the page count and a first-page thumbnail. */
export async function inspectPdf(data: ArrayBuffer | Uint8Array, width = 150): Promise<PdfInfo> {
  const doc = await openPdf(data)
  try {
    const page = await doc.getPage(1)
    const base = page.getViewport({ scale: 1 })
    const scale = width / base.width
    const viewport = page.getViewport({ scale })
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.floor(viewport.width))
    canvas.height = Math.max(1, Math.floor(viewport.height))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('Canvas 2D context unavailable')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    await page.render({ canvasContext: context, viewport, background: '#ffffff' }).promise
    page.cleanup()
    return { pageCount: doc.numPages, thumbnail: canvas.toDataURL('image/jpeg', 0.72) }
  } finally {
    await doc.destroy()
  }
}

export type PdfErrorCode = 'password' | 'corrupt' | 'unknown'

export function classifyPdfError(error: unknown): PdfErrorCode {
  const name = (error as { name?: string })?.name ?? ''
  const message = String((error as { message?: string })?.message ?? error ?? '').toLowerCase()
  if (
    name === 'PasswordException' ||
    /password|passwort|encrypted|verschlüssel|verschluesselt/.test(message)
  ) {
    return 'password'
  }
  // Only treat PDF-specific parse errors as "corrupt". Generic JavaScript
  // errors (e.g. from a canvas or worker) must stay "unknown" so that the
  // compressor can fall back to the main thread instead of blaming the file.
  if (
    name === 'InvalidPDFException' ||
    name === 'FormatError' ||
    /invalid pdf|invalid pdf structure|invalid xref|broken xref|corrupt|beschädigt|beschaedigt|malformed|format error|unexpected end of|missing (?:endobj|startxref)|repair/i.test(
      message,
    )
  ) {
    return 'corrupt'
  }
  return 'unknown'
}
