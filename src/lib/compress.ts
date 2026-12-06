import {
  CompressionResult,
  compressPdf,
  createDomCanvas,
} from './compressCore'
import { classifyPdfError } from './pdfjs'

export type { CompressionResult }

export type CompressionErrorCode = 'password' | 'corrupt' | 'unknown'

export class CompressionError extends Error {
  code: CompressionErrorCode

  constructor(code: CompressionErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'CompressionError'
    this.code = code
  }
}

interface WorkerDoneMessage {
  type: 'done'
  result: CompressionResult & { bytes: ArrayBuffer }
}

interface WorkerProgressMessage {
  type: 'progress'
  value: number
}

interface WorkerErrorMessage {
  type: 'error'
  code: CompressionErrorCode
  message: string
}

type WorkerMessage = WorkerDoneMessage | WorkerProgressMessage | WorkerErrorMessage

function runCompressionWorker(
  bytes: Uint8Array,
  targetBytes: number,
  onProgress?: (fraction: number) => void,
): Promise<CompressionResult> {
  return new Promise<CompressionResult>((resolve, reject) => {
    const worker = new Worker(new URL('../workers/compress.worker.ts', import.meta.url), {
      type: 'module',
    })
    let settled = false

    const cleanup = () => {
      worker.terminate()
    }

    worker.onmessage = (event: MessageEvent<WorkerMessage>) => {
      const message = event.data
      if (message.type === 'progress') {
        onProgress?.(message.value)
        return
      }
      if (message.type === 'done') {
        settled = true
        cleanup()
        const { bytes: buffer, ...rest } = message.result
        resolve({ ...rest, bytes: new Uint8Array(buffer) })
        return
      }
      if (message.type === 'error') {
        settled = true
        cleanup()
        reject(new CompressionError(message.code, message.message))
      }
    }

    worker.onerror = (event) => {
      if (settled) return
      settled = true
      cleanup()
      reject(new Error(event.message || 'Compression worker failed'))
    }

    const copy = bytes.slice()
    worker.postMessage({ type: 'start', data: copy.buffer, targetBytes }, [copy.buffer])
  })
}

function canUseWorker(): boolean {
  return (
    typeof Worker !== 'undefined' &&
    typeof OffscreenCanvas !== 'undefined' &&
    typeof new OffscreenCanvas(1, 1).convertToBlob === 'function'
  )
}

/**
 * Tries a Web Worker first (keeps the UI responsive). Falls back to a
 * main-thread, page-by-page implementation if workers/OffscreenCanvas
 * are unavailable or fail. A genuine password error is not retried; every
 * other worker failure gets a second chance on the main thread, which is
 * more forgiving on browsers where worker-based pdf.js rendering is flaky.
 */
export async function compressPdfSmart(
  bytes: Uint8Array,
  targetBytes: number,
  onProgress?: (fraction: number) => void,
): Promise<CompressionResult> {
  if (!Number.isFinite(targetBytes) || targetBytes <= 0 || bytes.byteLength <= targetBytes) {
    return {
      bytes,
      pageCount: 0,
      originalSize: bytes.byteLength,
      finalSize: bytes.byteLength,
      compressed: false,
      targetReached: bytes.byteLength <= targetBytes,
      keptOriginal: true,
    }
  }

  if (canUseWorker()) {
    try {
      return await runCompressionWorker(bytes, targetBytes, onProgress)
    } catch (error) {
      if (error instanceof CompressionError && error.code === 'password') throw error
      // Worker/OffscreenCanvas/pdf.js failed - use the main-thread fallback.
    }
  }

  try {
    return await compressPdf(bytes, targetBytes, createDomCanvas, onProgress)
  } catch (error) {
    if (error instanceof CompressionError) throw error
    const code = classifyPdfError(error)
    throw new CompressionError(code === 'password' ? 'password' : 'unknown', String(error))
  }
}
