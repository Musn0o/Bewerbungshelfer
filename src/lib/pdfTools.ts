import { PDFDocument } from 'pdf-lib'
import { addImagePage } from './images'

export type MergeErrorCode = 'password' | 'corrupt' | 'unknown'

export class MergeError extends Error {
  code: MergeErrorCode

  constructor(code: MergeErrorCode, message?: string) {
    super(message ?? code)
    this.name = 'MergeError'
    this.code = code
  }
}

export interface MergeSource {
  kind: 'pdf' | 'image'
  name: string
  data: Uint8Array
}

function classify(error: unknown): MergeErrorCode {
  const name = (error as { name?: string })?.name ?? ''
  const message = String((error as { message?: string })?.message ?? error ?? '')
  if (name === 'EncryptedPDFError' || /encrypted|verschlüssel|password/i.test(message)) {
    return 'password'
  }
  return 'corrupt'
}

/**
 * Merges PDFs and already-normalised image bytes (JPEG) into one PDF,
 * preserving page order.
 */
export async function mergeSources(
  sources: MergeSource[],
  onProgress?: (fraction: number) => void,
): Promise<Uint8Array> {
  const output = await PDFDocument.create()

  for (let index = 0; index < sources.length; index += 1) {
    const source = sources[index]
    try {
      if (source.kind === 'pdf') {
        const doc = await PDFDocument.load(source.data, { updateMetadata: false })
        const pages = await output.copyPages(doc, doc.getPageIndices())
        for (const page of pages) output.addPage(page)
      } else {
        await addImagePage(output, source.data)
      }
    } catch (error) {
      if (error instanceof MergeError) throw error
      throw new MergeError(classify(error), `Could not read ${source.name}`)
    }
    onProgress?.((index + 1) / sources.length)
  }

  return output.save()
}
