import { PDFDocument } from 'pdf-lib'

const A4 = { width: 595.28, height: 841.89 }

export type ImageErrorCode = 'heic' | 'unsupported' | 'decode'

export class ImageError extends Error {
  code: ImageErrorCode

  constructor(code: ImageErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'ImageError'
    this.code = code
  }
}

export function isHeicFile(file: File | Blob & { name?: string }): boolean {
  const name = 'name' in file ? (file as File).name : ''
  const type = (file.type || '').toLowerCase()
  return (
    type === 'image/heic' ||
    type === 'image/heif' ||
    /\.hei[cf]$/i.test(name)
  )
}

export function isImageFile(file: File): boolean {
  return (file.type || '').startsWith('image/') || /\.(jpe?g|png|heic|heif)$/i.test(file.name)
}

export function isPdfFile(file: File): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

async function convertHeicToJpeg(file: File): Promise<Blob> {
  try {
    const module = await import('heic2any')
    const heic2any = module.default
    const result = await heic2any({
      blob: file,
      toType: 'image/jpeg',
      quality: 0.9,
    })
    const blob = Array.isArray(result) ? result[0] : result
    if (!blob) throw new Error('empty')
    return blob
  } catch {
    throw new ImageError('heic')
  }
}

type DecodedImage = ImageBitmap | HTMLImageElement

async function decodeImage(blob: Blob): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(blob, { imageOrientation: 'from-image' })
    } catch {
      /* fall back to <img> below */
    }
  }
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(url)
      resolve(image)
    }
    image.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new ImageError('decode'))
    }
    image.src = url
  })
}

function imageSize(image: DecodedImage): { width: number; height: number } {
  if ('naturalWidth' in image) {
    return { width: image.naturalWidth, height: image.naturalHeight }
  }
  return { width: image.width, height: image.height }
}

function canvasToBlob(canvas: HTMLCanvasElement, quality = 0.9): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new ImageError('decode'))),
        'image/jpeg',
        quality,
      )
      return
    }
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', quality)
      const base64 = dataUrl.split(',')[1] ?? ''
      const binary = atob(base64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
      resolve(new Blob([bytes], { type: 'image/jpeg' }))
    } catch {
      reject(new ImageError('decode'))
    }
  })
}

export interface PreparedImage {
  bytes: Uint8Array
  previewDataUrl: string
  width: number
  height: number
}

/**
 * Converts a phone photo or image into an upright JPEG (EXIF orientation applied),
 * capped at `maxDimension` so large phone photos do not exhaust memory.
 */
export async function prepareImageFile(file: File, maxDimension = 2400): Promise<PreparedImage> {
  let blob: Blob = file
  if (isHeicFile(file)) {
    blob = await convertHeicToJpeg(file)
  } else if (!(file.type || '').startsWith('image/') && !/\.(jpe?g|png)$/i.test(file.name)) {
    throw new ImageError('unsupported')
  }

  let decoded: DecodedImage
  try {
    decoded = await decodeImage(blob)
  } catch {
    throw new ImageError('unsupported')
  }

  try {
    const { width, height } = imageSize(decoded)
    if (!width || !height) throw new ImageError('decode')
    const scale = Math.min(1, maxDimension / Math.max(width, height))
    const targetWidth = Math.max(1, Math.round(width * scale))
    const targetHeight = Math.max(1, Math.round(height * scale))

    const canvas = document.createElement('canvas')
    canvas.width = targetWidth
    canvas.height = targetHeight
    const context = canvas.getContext('2d')
    if (!context) throw new ImageError('decode')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, targetWidth, targetHeight)
    context.imageSmoothingQuality = 'high'
    context.drawImage(decoded, 0, 0, targetWidth, targetHeight)

    const thumbScale = Math.min(1, 420 / Math.max(targetWidth, targetHeight))
    const thumb = document.createElement('canvas')
    thumb.width = Math.max(1, Math.round(targetWidth * thumbScale))
    thumb.height = Math.max(1, Math.round(targetHeight * thumbScale))
    const thumbContext = thumb.getContext('2d')
    if (thumbContext) {
      thumbContext.fillStyle = '#ffffff'
      thumbContext.fillRect(0, 0, thumb.width, thumb.height)
      thumbContext.drawImage(canvas, 0, 0, thumb.width, thumb.height)
    }
    const previewDataUrl = thumb.toDataURL('image/jpeg', 0.72)

    const output = await canvasToBlob(canvas, 0.9)
    const bytes = new Uint8Array(await output.arrayBuffer())
    return { bytes, previewDataUrl, width: targetWidth, height: targetHeight }
  } finally {
    if ('close' in decoded && typeof decoded.close === 'function') decoded.close()
  }
}

export async function addImagePage(pdfDoc: PDFDocument, jpegBytes: Uint8Array): Promise<void> {
  const image = await pdfDoc.embedJpg(jpegBytes)
  const page = pdfDoc.addPage([A4.width, A4.height])
  const margin = 24
  const maxWidth = A4.width - margin * 2
  const maxHeight = A4.height - margin * 2
  const scale = Math.min(maxWidth / image.width, maxHeight / image.height)
  const width = image.width * scale
  const height = image.height * scale
  page.drawImage(image, {
    x: (A4.width - width) / 2,
    y: (A4.height - height) / 2,
    width,
    height,
  })
}

export async function imageBytesToPdf(jpegBytes: Uint8Array): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create()
  await addImagePage(pdfDoc, jpegBytes)
  return pdfDoc.save()
}
