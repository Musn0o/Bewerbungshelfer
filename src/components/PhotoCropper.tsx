import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

interface PhotoCropperProps {
  value: string
  onChange: (dataUrl: string) => void
  title: string
  hint: string
  uploadLabel: string
  changeLabel: string
  removeLabel: string
  zoomLabel: string
  horizontalLabel: string
  verticalLabel: string
  applyLabel: string
  cancelLabel: string
}

const OUTPUT_WIDTH = 350
const OUTPUT_HEIGHT = 450

export function PhotoCropper({
  value,
  onChange,
  title,
  hint,
  uploadLabel,
  changeLabel,
  removeLabel,
  zoomLabel,
  horizontalLabel,
  verticalLabel,
  applyLabel,
  cancelLabel,
}: PhotoCropperProps) {
  const { t } = useTranslation()
  const inputRef = useRef<HTMLInputElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [source, setSource] = useState('')
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [zoom, setZoom] = useState(1)
  const [offsetX, setOffsetX] = useState(0)
  const [offsetY, setOffsetY] = useState(0)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!source) {
      setImage(null)
      return
    }
    const loaded = new Image()
    loaded.onload = () => setImage(loaded)
    loaded.onerror = () => {
      setError('image')
      setImage(null)
    }
    loaded.src = source
    return () => {
      loaded.onload = null
      loaded.onerror = null
    }
  }, [source])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !image) return
    const context = canvas.getContext('2d')
    if (!context) return
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    const scale = Math.max(canvas.width / image.width, canvas.height / image.height) * zoom
    const width = image.width * scale
    const height = image.height * scale
    const rangeX = Math.max(0, (width - canvas.width) / 2)
    const rangeY = Math.max(0, (height - canvas.height) / 2)
    const x = (canvas.width - width) / 2 + (offsetX / 100) * rangeX
    const y = (canvas.height - height) / 2 + (offsetY / 100) * rangeY
    context.imageSmoothingQuality = 'high'
    context.drawImage(image, x, y, width, height)
  }, [image, zoom, offsetX, offsetY])

  const openFile = (file: File | undefined) => {
    setError('')
    if (!file) return
    if (!/^image\/(png|jpe?g)$/i.test(file.type)) {
      setError('type')
      return
    }
    if (file.size > 12 * 1024 * 1024) {
      setError('size')
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      setSource(String(reader.result ?? ''))
      setZoom(1)
      setOffsetX(0)
      setOffsetY(0)
    }
    reader.onerror = () => setError('image')
    reader.readAsDataURL(file)
  }

  const applyCrop = () => {
    const canvas = canvasRef.current
    if (!canvas) return
    onChange(canvas.toDataURL('image/jpeg', 0.86))
    setSource('')
    setImage(null)
  }

  const cancelCrop = () => {
    setSource('')
    setImage(null)
    setError('')
  }

  return (
    <div className="space-y-3">
      <div>
        <p className="label">{title}</p>
        <p className="hint">{hint}</p>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg"
        className="sr-only"
        onChange={(event) => {
          openFile(event.target.files?.[0])
          event.target.value = ''
        }}
      />

      {source ? (
        <div className="space-y-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700">
          <canvas
            ref={canvasRef}
            width={OUTPUT_WIDTH}
            height={OUTPUT_HEIGHT}
            className="mx-auto h-auto w-full max-w-[280px] rounded-lg border border-slate-200 bg-white dark:border-slate-700"
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              {zoomLabel}
              <input
                type="range"
                min="1"
                max="2.5"
                step="0.01"
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="mt-1 w-full accent-brand-600"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              {horizontalLabel}
              <input
                type="range"
                min="-100"
                max="100"
                step="1"
                value={offsetX}
                onChange={(event) => setOffsetX(Number(event.target.value))}
                className="mt-1 w-full accent-brand-600"
              />
            </label>
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">
              {verticalLabel}
              <input
                type="range"
                min="-100"
                max="100"
                step="1"
                value={offsetY}
                onChange={(event) => setOffsetY(Number(event.target.value))}
                className="mt-1 w-full accent-brand-600"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" onClick={applyCrop}>
              {applyLabel}
            </button>
            <button type="button" className="btn-secondary" onClick={cancelCrop}>
              {cancelLabel}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {value ? (
            <img
              src={value}
              alt=""
              className="h-[135px] w-[105px] rounded-lg border border-slate-200 object-cover dark:border-slate-700"
            />
          ) : (
            <div className="flex h-[135px] w-[105px] items-center justify-center rounded-lg border border-dashed border-slate-300 text-center text-xs text-slate-500 dark:border-slate-600 dark:text-slate-400">
              35:45
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => inputRef.current?.click()}
            >
              {value ? changeLabel : uploadLabel}
            </button>
            {value && (
              <button type="button" className="btn-danger" onClick={() => onChange('')}>
                {removeLabel}
              </button>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="text-sm font-medium text-red-700 dark:text-red-300">
          {error === 'type'
            ? t('cv.photo.errorType')
            : error === 'size'
              ? t('cv.photo.errorSize')
              : t('cv.photo.errorRead')}
        </p>
      )}
    </div>
  )
}
