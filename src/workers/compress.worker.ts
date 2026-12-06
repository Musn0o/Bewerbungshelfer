/// <reference lib="webworker" />
// pdf.js assumes a window when it spins up its own worker. Importing the
// worker bundle exposes `globalThis.pdfjsWorker`, so pdf.js can use its
// in-thread loopback handler instead. This keeps compression off the main
// thread without relying on nested workers.
import 'pdfjs-dist/build/pdf.worker.min.js'
import { compressPdf, createOffscreenCanvas } from '../lib/compressCore'
import { classifyPdfError } from '../lib/pdfjs'

interface StartMessage {
  type: 'start'
  data: ArrayBuffer
  targetBytes: number
}

const scope = self as unknown as DedicatedWorkerGlobalScope

scope.onmessage = async (event: MessageEvent<StartMessage>) => {
  const message = event.data
  if (!message || message.type !== 'start') return

  try {
    const result = await compressPdf(
      new Uint8Array(message.data),
      message.targetBytes,
      createOffscreenCanvas,
      (fraction) => scope.postMessage({ type: 'progress', value: fraction }),
    )
    const buffer = result.bytes.buffer
    scope.postMessage(
      {
        type: 'done',
        result: {
          ...result,
          bytes: buffer,
        },
      },
      [buffer],
    )
  } catch (error) {
    scope.postMessage({
      type: 'error',
      code: classifyPdfError(error),
      message: String((error as { message?: string })?.message ?? error),
    })
  }
}
