import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { openPdf, renderPdfPage } from '../lib/pdfjs'
import { Spinner } from './Notice'

interface PdfPreviewProps {
  bytes: Uint8Array | null
  loading?: boolean
  error?: string
}

export function PdfPreview({ bytes, loading = false, error }: PdfPreviewProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [pageCount, setPageCount] = useState<number | null>(null)
  const [renderError, setRenderError] = useState<string>('')

  useEffect(() => {
    let cancelled = false
    const canvas = canvasRef.current
    if (!bytes || !canvas) {
      setPageCount(null)
      return
    }
    setRenderError('')
    ;(async () => {
      try {
        const doc = await openPdf(bytes)
        if (cancelled) {
          await doc.destroy()
          return
        }
        setPageCount(doc.numPages)
        await renderPdfPage(doc, 1, canvas, 900)
        await doc.destroy()
      } catch {
        if (!cancelled) setRenderError(t('generate.noPdfPreview'))
      }
    })()
    return () => {
      cancelled = true
    }
  }, [bytes, t])

  return (
    <div className="space-y-2">
      <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-2 dark:border-slate-700 dark:bg-slate-800">
        {(loading || (bytes && !pageCount && !renderError)) && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/70 text-brand-700 dark:bg-slate-900/70 dark:text-brand-200">
            <Spinner className="h-6 w-6" />
          </div>
        )}
        {!bytes && !loading && (
          <div className="flex h-64 items-center justify-center text-sm text-slate-500 dark:text-slate-400">
            {t('generate.preview')}
          </div>
        )}
        <canvas ref={canvasRef} className="mx-auto h-auto w-full max-w-full rounded-lg shadow-sm" />
        {error && (
          <div className="flex h-64 items-center justify-center p-4 text-center text-sm text-red-700 dark:text-red-300">
            {error}
          </div>
        )}
        {renderError && (
          <div className="flex h-64 items-center justify-center p-4 text-center text-sm text-red-700 dark:text-red-300">
            {renderError}
          </div>
        )}
      </div>
      {pageCount !== null && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          {t('generate.pages', { count: pageCount })}
        </p>
      )}
    </div>
  )
}
