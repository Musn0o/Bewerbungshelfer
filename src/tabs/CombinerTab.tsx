import { useMemo, useRef, useState, type CSSProperties } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Notice, Spinner } from '../components/Notice'
import { formatBytes } from '../lib/date'
import { downloadBytes } from '../lib/download'
import {
  ImageError,
  isHeicFile,
  isImageFile,
  isPdfFile,
  prepareImageFile,
} from '../lib/images'
import { classifyPdfError, inspectPdf } from '../lib/pdfjs'
import { MergeError, mergeSources, type MergeSource } from '../lib/pdfTools'
import { CompressionError, compressPdfSmart } from '../lib/compress'
import {
  buildApplicationFilename,
  ensurePdfExtension,
  sanitizeFilenameInput,
} from '../lib/sanitize'
import { getFirstName, getLastName, newId } from '../lib/types'
import { useAppData } from '../state/AppDataContext'

const MAX_FILE_SIZE = 100 * 1024 * 1024

type Target = 'original' | '5' | '2' | '1'

interface CombinerItem {
  id: string
  file: File
  kind: 'pdf' | 'image'
  name: string
  size: number
  lastModified: number
  pageCount: number
  thumbnail: string
  imageBytes?: Uint8Array
}

interface CombinedResult {
  bytes: Uint8Array
  filename: string
  originalSize: number
  finalSize: number
  compressed: boolean
  targetReached: boolean
  keptOriginal: boolean
  target: Target
  autoNamed: boolean
  compressionFailed: boolean
}

function groupOf(item: CombinerItem): number {
  const name = item.name.toLowerCase()
  if (/anschreiben|cover.?letter|bewerbungsschreiben/.test(name)) return 0
  if (/lebenslauf|curriculum|\bcv\b|resume/.test(name)) return 1
  return 2
}

export function CombinerTab() {
  const { t } = useTranslation()
  const { data } = useAppData()
  const [items, setItems] = useState<CombinerItem[]>([])
  const [target, setTarget] = useState<Target>('original')
  const [nameInput, setNameInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [stage, setStage] = useState<'merge' | 'compress'>('merge')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [addError, setAddError] = useState('')
  const [status, setStatus] = useState('')
  const [dragging, setDragging] = useState(false)
  const [result, setResult] = useState<CombinedResult | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const suggestedName = useMemo(
    () =>
      buildApplicationFilename(
        getLastName(data.profile.fullName),
        getFirstName(data.profile.fullName),
      ),
    [data.profile.fullName],
  )

  const totalPages = items.reduce((sum, item) => sum + item.pageCount, 0)

  const handleFiles = async (fileList: FileList | File[]) => {
    setAddError('')
    setStatus('')
    const files = Array.from(fileList)
    const nextItems: CombinerItem[] = []

    for (const file of files) {
      if (file.size > MAX_FILE_SIZE) {
        setAddError(t('common.fileTooLarge'))
        continue
      }
      if (isPdfFile(file)) {
        try {
          const bytes = new Uint8Array(await file.arrayBuffer())
          const info = await inspectPdf(bytes)
          nextItems.push({
            id: newId(),
            file,
            kind: 'pdf',
            name: file.name,
            size: file.size,
            lastModified: file.lastModified,
            pageCount: info.pageCount,
            thumbnail: info.thumbnail,
          })
        } catch (inspectError) {
          setAddError(
            classifyPdfError(inspectError) === 'password'
              ? t('combiner.passwordError')
              : t('combiner.corruptError'),
          )
        }
      } else if (isImageFile(file)) {
        try {
          const prepared = await prepareImageFile(file)
          nextItems.push({
            id: newId(),
            file,
            kind: 'image',
            name: file.name,
            size: file.size,
            lastModified: file.lastModified,
            pageCount: 1,
            thumbnail: prepared.previewDataUrl,
            imageBytes: prepared.bytes,
          })
        } catch (imageError) {
          if (imageError instanceof ImageError && imageError.code === 'heic') {
            setAddError(t('combiner.heicError'))
          } else if (isHeicFile(file)) {
            setAddError(t('combiner.heicError'))
          } else {
            setAddError(t('combiner.corruptError'))
          }
        }
      } else {
        setAddError(t('combiner.corruptError'))
      }
    }

    if (nextItems.length > 0) {
      setItems((current) => [...current, ...nextItems])
      setResult(null)
    }
  }

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files?.length) void handleFiles(event.dataTransfer.files)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    setItems((current) => {
      const oldIndex = current.findIndex((item) => item.id === active.id)
      const newIndex = current.findIndex((item) => item.id === over.id)
      if (oldIndex < 0 || newIndex < 0) return current
      return arrayMove(current, oldIndex, newIndex)
    })
  }

  const moveItem = (index: number, delta: number) => {
    setItems((current) => {
      const targetIndex = index + delta
      if (targetIndex < 0 || targetIndex >= current.length) return current
      const next = [...current]
      ;[next[index], next[targetIndex]] = [next[targetIndex], next[index]]
      return next
    })
  }

  const applySuggestedOrder = () => {
    setItems((current) =>
      [...current].sort((a, b) => {
        const groupDiff = groupOf(a) - groupOf(b)
        if (groupDiff !== 0) return groupDiff
        return b.lastModified - a.lastModified
      }),
    )
    setStatus(t('combiner.suggestApplied'))
  }

  const errorMessage = (caught: unknown): string => {
    if (caught instanceof MergeError) {
      return caught.code === 'password' ? t('combiner.passwordError') : t('combiner.corruptError')
    }
    if (caught instanceof CompressionError) {
      return caught.code === 'password' ? t('combiner.passwordError') : t('combiner.corruptError')
    }
    if (caught instanceof ImageError && caught.code === 'heic') return t('combiner.heicError')
    return t('combiner.mergeError')
  }

  const handleMerge = async () => {
    if (items.length === 0) {
      setError(t('combiner.needFiles'))
      return
    }
    setBusy(true)
    setError('')
    setStatus('')
    setResult(null)
    setStage('merge')
    setProgress(0)

    try {
      const sources: MergeSource[] = []
      for (const item of items) {
        if (item.kind === 'pdf') {
          sources.push({
            kind: 'pdf',
            name: item.name,
            data: new Uint8Array(await item.file.arrayBuffer()),
          })
        } else {
          if (!item.imageBytes) throw new ImageError('decode')
          sources.push({ kind: 'image', name: item.name, data: item.imageBytes })
        }
      }

      const merged = await mergeSources(sources, (fraction) =>
        setProgress(target === 'original' ? fraction : fraction * 0.55),
      )

      let finalBytes = merged
      let compressed = false
      let keptOriginal = false
      let targetReached = true
      let compressionFailed = false

      if (target !== 'original') {
        setStage('compress')
        const targetBytes = Number(target) * 1024 * 1024
        try {
          const compression = await compressPdfSmart(merged, targetBytes, (fraction) =>
            setProgress(0.55 + fraction * 0.45),
          )
          finalBytes = compression.bytes
          compressed = compression.compressed
          keptOriginal = compression.keptOriginal
          targetReached = compression.targetReached
        } catch (caught) {
          // Keep the successfully merged PDF. A compression failure must never
          // force the user to upload everything again.
          compressionFailed = true
          finalBytes = merged
          compressed = false
          keptOriginal = false
          targetReached = false
          if (caught instanceof CompressionError && caught.code === 'password') {
            setError(t('combiner.passwordError'))
          }
        }
      }

      setProgress(1)
      const autoNamed = !nameInput.trim()
      const filename = ensurePdfExtension(
        autoNamed ? suggestedName : sanitizeFilenameInput(nameInput),
      )
      setResult({
        bytes: finalBytes,
        filename,
        originalSize: merged.byteLength,
        finalSize: finalBytes.byteLength,
        compressed,
        targetReached,
        keptOriginal,
        target,
        autoNamed,
        compressionFailed,
      })
      setStatus(
        compressionFailed
          ? t('combiner.compressionFailedStatus')
          : t('combiner.compressionDone', { size: formatBytes(finalBytes.byteLength) }),
      )
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy(false)
    }
  }

  const resetAll = () => {
    setItems([])
    setResult(null)
    setError('')
    setStatus('')
    setAddError('')
    setNameInput('')
    setProgress(0)
  }

  const targets: Array<{ value: Target; label: string }> = [
    { value: 'original', label: t('combiner.targetOriginal') },
    { value: '5', label: t('combiner.target5') },
    { value: '2', label: t('combiner.target2') },
    { value: '1', label: t('combiner.target1') },
  ]

  return (
    <div className="space-y-5">
      <div className="space-y-1">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t('combiner.title')}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-300">{t('combiner.intro')}</p>
      </div>

      <div className="card space-y-3">
        <div
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
          className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-8 text-center transition ${
            dragging
              ? 'border-brand-500 bg-brand-50 dark:border-brand-400 dark:bg-brand-950/40'
              : 'border-slate-300 bg-slate-50 dark:border-slate-600 dark:bg-slate-900'
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept=".pdf,application/pdf,image/*,.heic,.heif"
            className="sr-only"
            onChange={(event) => {
              if (event.target.files?.length) void handleFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <button type="button" className="btn-primary" onClick={() => inputRef.current?.click()}>
            {t('combiner.addFiles')}
          </button>
          <p className="font-medium text-slate-700 dark:text-slate-200">{t('combiner.dropHere')}</p>
          <p className="hint">{t('combiner.dropHint')}</p>
        </div>
        {addError && <Notice tone="warn">{addError}</Notice>}
      </div>

      {items.length > 1 && (
        <Notice tone="info">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{t('combiner.suggestHint')}</span>
            <button
              type="button"
              className="btn-secondary min-h-[40px] px-3 py-1.5 text-sm"
              onClick={applySuggestedOrder}
              disabled={busy}
            >
              {t('combiner.suggestOrder')}
            </button>
          </div>
        </Notice>
      )}

      <div className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">
            {t('combiner.addFiles')} ({items.length})
          </h2>
          {items.length > 0 && (
            <span className="hint">
              {t('combiner.pageCount', { count: totalPages })}
            </span>
          )}
        </div>

        {items.length === 0 ? (
          <p className="hint">{t('combiner.empty')}</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={items.map((item) => item.id)} strategy={verticalListSortingStrategy}>
              <ul className="space-y-2">
                {items.map((item, index) => (
                  <SortableFileItem
                    key={item.id}
                    item={item}
                    index={index}
                    total={items.length}
                    disabled={busy}
                    onRemove={() => {
                      setItems((current) => current.filter((entry) => entry.id !== item.id))
                      setResult(null)
                    }}
                    onMove={moveItem}
                  />
                ))}
              </ul>
            </SortableContext>
          </DndContext>
        )}
      </div>

      <div className="card space-y-4">
        <div>
          <label className="label" htmlFor="output-name">
            {t('combiner.nameLabel')}
          </label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              id="output-name"
              className="input flex-1"
              value={nameInput}
              onChange={(event) => setNameInput(event.target.value)}
              placeholder={suggestedName}
            />
            <button
              type="button"
              className="btn-secondary shrink-0"
              onClick={() => setNameInput(suggestedName)}
              disabled={busy}
            >
              {t('combiner.autoName')}
            </button>
          </div>
          <p className="hint mt-1">{t('combiner.nameHint')}</p>
          {!nameInput.trim() && (
            <p className="mt-1 text-sm font-medium text-brand-800 dark:text-brand-200">
              {t('combiner.nameAutoUsed', { filename: suggestedName })}
            </p>
          )}
        </div>

        <fieldset>
          <legend className="label">{t('combiner.target')}</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {targets.map((option) => (
              <label
                key={option.value}
                className={`flex min-h-[48px] cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 ${
                  target === option.value
                    ? 'border-brand-500 bg-brand-50 text-brand-900 dark:border-brand-500 dark:bg-brand-950/50 dark:text-brand-100'
                    : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-600 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <input
                  type="radio"
                  name="compression-target"
                  value={option.value}
                  checked={target === option.value}
                  onChange={() => setTarget(option.value)}
                  className="h-5 w-5 accent-brand-600"
                />
                <span className="text-sm font-semibold">{option.label}</span>
              </label>
            ))}
          </div>
          <p className="hint mt-2">{t('combiner.compressionHint')}</p>
        </fieldset>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            className="btn-primary"
            onClick={() => void handleMerge()}
            disabled={busy || items.length === 0}
          >
            {busy ? <Spinner /> : null}
            {t('combiner.merge')}
          </button>
          <button type="button" className="btn-secondary" onClick={resetAll} disabled={busy}>
            {t('combiner.reset')}
          </button>
        </div>

        {busy && (
          <div className="space-y-1" aria-live="polite">
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {stage === 'compress'
                ? t('combiner.compressing', { percent: Math.round(progress * 100) })
                : t('combiner.merging')}
            </p>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-700">
              <div
                className="h-full rounded-full bg-brand-600 transition-all"
                style={{ width: `${Math.max(2, Math.round(progress * 100))}%` }}
              />
            </div>
          </div>
        )}

        {status && !busy && <Notice tone="success">{status}</Notice>}
        {error && <Notice tone="danger">{error}</Notice>}
      </div>

      {result && (
        <div className="card space-y-3">
          <h2 className="text-lg font-semibold text-slate-900 dark:text-white">{t('combiner.result')}</h2>
          <dl className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <dt className="hint">{t('combiner.originalSize')}</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">
                {formatBytes(result.originalSize)}
              </dd>
            </div>
            <div>
              <dt className="hint">{t('combiner.finalSize')}</dt>
              <dd className="font-semibold text-slate-900 dark:text-white">
                {formatBytes(result.finalSize)}
              </dd>
            </div>
          </dl>
          {result.autoNamed && (
            <Notice tone="info">
              {t('combiner.nameAutoUsed', { filename: result.filename })}
            </Notice>
          )}
          {result.compressionFailed && (
            <Notice tone="warn">{t('combiner.compressionFailed')}</Notice>
          )}
          {result.compressed && result.targetReached && (
            <Notice tone="warn">{t('combiner.compressionHint')}</Notice>
          )}
          {result.keptOriginal && result.target !== 'original' && (
            <Notice tone="info">{t('combiner.keepingOriginal')}</Notice>
          )}
          {result.compressed && !result.targetReached && (
            <Notice tone="warn">{t('combiner.compressionTargetNotReached')}</Notice>
          )}
          {result.target === 'original' && !result.compressed && (
            <Notice tone="success">{t('combiner.compressionDone', { size: formatBytes(result.finalSize) })}</Notice>
          )}
          <button
            type="button"
            className="btn-primary w-full sm:w-auto"
            onClick={() => downloadBytes(result.bytes, result.filename)}
          >
            {t('combiner.download')} · {result.filename}
          </button>
        </div>
      )}
    </div>
  )
}

interface SortableFileItemProps {
  item: CombinerItem
  index: number
  total: number
  disabled: boolean
  onRemove: () => void
  onMove: (index: number, delta: number) => void
}

function SortableFileItem({ item, index, total, disabled, onRemove, onMove }: SortableFileItemProps) {
  const { t } = useTranslation()
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.id,
    disabled,
  })
  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
  }

  return (
    <li
      ref={setNodeRef}
      style={style}
      className={`flex items-center gap-2 rounded-xl border bg-white p-2 dark:bg-slate-900 ${
        isDragging
          ? 'z-10 border-brand-400 shadow-lg'
          : 'border-slate-200 dark:border-slate-700'
      }`}
    >
      <button
        type="button"
        className="flex h-11 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 active:cursor-grabbing dark:hover:bg-slate-800 dark:hover:text-slate-200"
        aria-label={`${t('combiner.moveUp')} / ${t('combiner.moveDown')}`}
        {...attributes}
        {...listeners}
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true" fill="currentColor">
          <circle cx="9" cy="6" r="1.5" />
          <circle cx="15" cy="6" r="1.5" />
          <circle cx="9" cy="12" r="1.5" />
          <circle cx="15" cy="12" r="1.5" />
          <circle cx="9" cy="18" r="1.5" />
          <circle cx="15" cy="18" r="1.5" />
        </svg>
      </button>

      <img
        src={item.thumbnail}
        alt=""
        className="h-16 w-12 shrink-0 rounded border border-slate-200 bg-white object-contain dark:border-slate-700"
      />

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-slate-900 dark:text-white">{item.name}</p>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          <span className="badge badge-ok me-1 px-1.5 py-0">
            {item.kind === 'pdf' ? t('combiner.pdf') : t('combiner.image')}
          </span>
          {item.pageCount === 1
            ? t('combiner.pageCount', { count: 1 })
            : t('combiner.pageCount', { count: item.pageCount })}{' '}
          · {formatBytes(item.size)}
        </p>
      </div>

      <div className="flex shrink-0 flex-col gap-1 sm:flex-row">
        <button
          type="button"
          className="btn-secondary h-9 min-h-0 w-9 px-0 py-0"
          onClick={() => onMove(index, -1)}
          disabled={index === 0 || disabled}
          aria-label={t('combiner.moveUp')}
          title={t('combiner.moveUp')}
        >
          ↑
        </button>
        <button
          type="button"
          className="btn-secondary h-9 min-h-0 w-9 px-0 py-0"
          onClick={() => onMove(index, 1)}
          disabled={index === total - 1 || disabled}
          aria-label={t('combiner.moveDown')}
          title={t('combiner.moveDown')}
        >
          ↓
        </button>
        <button
          type="button"
          className="btn-danger h-9 min-h-0 w-9 px-0 py-0"
          onClick={onRemove}
          disabled={disabled}
          aria-label={t('combiner.remove')}
          title={t('combiner.remove')}
        >
          ×
        </button>
      </div>
    </li>
  )
}
