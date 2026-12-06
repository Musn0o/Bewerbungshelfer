import { PDFDocument } from 'pdf-lib'
import { openPdf } from './pdfjs'

export interface CanvasLike {
  width: number
  height: number
  context: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D
  toJpeg(quality: number): Promise<Uint8Array>
}

export type CanvasFactory = (width: number, height: number) => CanvasLike

export interface CompressionResult {
  bytes: Uint8Array
  pageCount: number
  originalSize: number
  finalSize: number
  compressed: boolean
  targetReached: boolean
  keptOriginal: boolean
}

export function createDomCanvas(width: number, height: number): CanvasLike {
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.floor(width))
  canvas.height = Math.max(1, Math.floor(height))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Canvas 2D context unavailable')
  return {
    width: canvas.width,
    height: canvas.height,
    context,
    toJpeg: (quality: number) =>
      new Promise<Uint8Array>((resolve, reject) => {
        canvas.toBlob(
          async (blob) => {
            if (!blob) {
              reject(new Error('JPEG encoding failed'))
              return
            }
            resolve(new Uint8Array(await blob.arrayBuffer()))
          },
          'image/jpeg',
          quality,
        )
      }),
  }
}

export function createOffscreenCanvas(width: number, height: number): CanvasLike {
  if (typeof OffscreenCanvas === 'undefined') {
    throw new Error('OffscreenCanvas is not available')
  }
  const canvas = new OffscreenCanvas(Math.max(1, Math.floor(width)), Math.max(1, Math.floor(height)))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('Offscreen canvas context unavailable')
  return {
    width: canvas.width,
    height: canvas.height,
    context,
    toJpeg: async (quality: number) => {
      const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality })
      return new Uint8Array(await blob.arrayBuffer())
    },
  }
}

const SCALES = [1.8, 1.5, 1.25, 1.0, 0.82, 0.66, 0.52, 0.42]
const QUALITIES = [0.86, 0.74, 0.62, 0.5, 0.4, 0.3, 0.22]

function startScaleIndex(targetPerPage: number): number {
  if (targetPerPage > 320_000) return 0
  if (targetPerPage > 200_000) return 1
  if (targetPerPage > 120_000) return 2
  if (targetPerPage > 70_000) return 3
  if (targetPerPage > 40_000) return 4
  return 5
}

function yieldToEventLoop(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0))
}

/**
 * Rasterises each page to JPEG and searches per page for the highest
 * quality/scale that fits the per-page budget. Falls back to the original
 * if compression would make the file larger.
 */
export async function compressPdf(
  data: Uint8Array,
  targetBytes: number,
  makeCanvas: CanvasFactory,
  onProgress?: (fraction: number) => void,
): Promise<CompressionResult> {
  const originalSize = data.byteLength

  if (!Number.isFinite(targetBytes) || targetBytes <= 0 || originalSize <= targetBytes) {
    return {
      bytes: data,
      pageCount: 0,
      originalSize,
      finalSize: originalSize,
      compressed: false,
      targetReached: originalSize <= targetBytes,
      keptOriginal: true,
    }
  }

  const doc = await openPdf(data)
  const pageCount = doc.numPages
  onProgress?.(0.02)

  const overheadBudget = Math.min(60_000, Math.floor(targetBytes * 0.1))
  const targetPerPage = Math.max(
    18_000,
    Math.floor((targetBytes - overheadBudget) / Math.max(1, pageCount)),
  )
  const firstScaleIndex = startScaleIndex(targetPerPage)

  interface RenderedPage {
    jpeg: Uint8Array
    width: number
    height: number
  }
  const rendered: RenderedPage[] = []

  try {
    for (let pageNumber = 1; pageNumber <= pageCount; pageNumber += 1) {
      const page = await doc.getPage(pageNumber)
      try {
        const base = page.getViewport({ scale: 1 })
        let chosen: RenderedPage | null = null

        for (let scaleIndex = firstScaleIndex; scaleIndex < SCALES.length; scaleIndex += 1) {
          const scale = SCALES[scaleIndex]
          const viewport = page.getViewport({ scale })
          const canvas = makeCanvas(viewport.width, viewport.height)
          const context = canvas.context
          context.save()
          context.fillStyle = '#ffffff'
          context.fillRect(0, 0, canvas.width, canvas.height)
          context.restore()

          await page.render({
            canvasContext: canvas.context as unknown as CanvasRenderingContext2D,
            viewport,
            background: '#ffffff',
          }).promise

          let smallest: Uint8Array | null = null
          for (const quality of QUALITIES) {
            const jpeg = await canvas.toJpeg(quality)
            smallest = jpeg
            if (jpeg.byteLength <= targetPerPage) {
              chosen = { jpeg, width: base.width, height: base.height }
              break
            }
          }

          if (chosen) break
          // Even the lowest quality at this scale was too large - try a smaller scale.
          if (smallest && scaleIndex === SCALES.length - 1) {
            chosen = { jpeg: smallest, width: base.width, height: base.height }
          }
        }

        if (!chosen) {
          // Extremely defensive: render once at the smallest scale.
          const scale = SCALES[SCALES.length - 1]
          const viewport = page.getViewport({ scale })
          const canvas = makeCanvas(viewport.width, viewport.height)
          await page.render({
            canvasContext: canvas.context as unknown as CanvasRenderingContext2D,
            viewport,
            background: '#ffffff',
          }).promise
          const jpeg = await canvas.toJpeg(0.2)
          chosen = { jpeg, width: base.width, height: base.height }
        }

        rendered.push(chosen)
        onProgress?.((pageNumber / pageCount) * 0.88 + 0.02)
        await yieldToEventLoop()
      } finally {
        page.cleanup()
      }
    }
  } finally {
    await doc.destroy()
  }

  onProgress?.(0.92)
  const output = await PDFDocument.create()
  for (let index = 0; index < rendered.length; index += 1) {
    const pageInfo = rendered[index]
    const image = await output.embedJpg(pageInfo.jpeg)
    const page = output.addPage([pageInfo.width, pageInfo.height])
    page.drawImage(image, {
      x: 0,
      y: 0,
      width: pageInfo.width,
      height: pageInfo.height,
    })
    onProgress?.(0.92 + ((index + 1) / rendered.length) * 0.07)
    if (index % 5 === 0) await yieldToEventLoop()
  }

  const compressedBytes = await output.save()
  onProgress?.(1)

  if (compressedBytes.byteLength >= originalSize) {
    return {
      bytes: data,
      pageCount,
      originalSize,
      finalSize: originalSize,
      compressed: false,
      targetReached: originalSize <= targetBytes,
      keptOriginal: true,
    }
  }

  return {
    bytes: compressedBytes,
    pageCount,
    originalSize,
    finalSize: compressedBytes.byteLength,
    compressed: true,
    targetReached: compressedBytes.byteLength <= targetBytes,
    keptOriginal: false,
  }
}
